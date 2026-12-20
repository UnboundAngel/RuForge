//! Linux drives: real block filesystems from mountinfo, sizes from statvfs. No folder is walked.

use std::path::{Path, PathBuf};

use super::Drive;
use crate::commands::mount_points::unescape_octal as unescape;

/// Filesystems that live on a disk; everything else (proc, tmpfs, overlay, cgroup, squashfs...) is not a drive.
const DISK_FS: &[&str] = &[
    "ext2", "ext3", "ext4", "xfs", "btrfs", "f2fs", "vfat", "exfat", "ntfs", "ntfs3", "fuseblk", "zfs", "jfs", "reiserfs", "hfsplus",
];

#[derive(Debug, PartialEq)]
struct Mount {
    dev: String,
    /// Path inside the filesystem that this mount shows; "/" for the filesystem itself.
    root: String,
    point: String,
    source: String,
    fstype: String,
}

fn parse_mountinfo(text: &str) -> Vec<Mount> {
    let mut out = Vec::new();
    for line in text.lines() {
        let Some((left, right)) = line.split_once(" - ") else { continue };
        let left: Vec<&str> = left.split(' ').collect();
        let right: Vec<&str> = right.split(' ').collect();
        if left.len() < 5 || right.len() < 2 || !DISK_FS.contains(&right[0]) {
            continue;
        }
        let source = unescape(right[1]);
        if !source.starts_with("/dev/") || source.starts_with("/dev/loop") {
            continue;
        }
        let point = unescape(left[4]);
        if is_noise_point(&point) {
            continue;
        }
        out.push(Mount { dev: left[2].to_string(), root: unescape(left[3]), point, source, fstype: right[0].to_string() });
    }
    out
}

fn is_noise_point(p: &str) -> bool {
    ["/snap/", "/var/snap/", "/boot/efi", "/var/lib/docker", "/var/lib/containers"]
        .iter()
        .any(|n| p == n.trim_end_matches('/') || p.starts_with(n))
}

/// Bind mounts and btrfs subvolumes repeat one filesystem. The system root stands for its filesystem,
/// then a mount of the whole filesystem, then the shortest mount point. Matching on the source device
/// too catches a repeat whose major:minor differs.
fn dedupe(mut mounts: Vec<Mount>) -> Vec<Mount> {
    let rank = |m: &Mount| (m.point != "/", m.root != "/", m.point.len());
    mounts.sort_by(|a, b| rank(a).cmp(&rank(b)).then_with(|| a.point.cmp(&b.point)));
    let mut devs = std::collections::HashSet::new();
    let mut sources = std::collections::HashSet::new();
    mounts.retain(|m| {
        let new_dev = devs.insert((m.dev.clone(), m.fstype.clone()));
        let new_source = sources.insert((m.source.clone(), m.fstype.clone()));
        new_dev && new_source
    });
    mounts.sort_by(|a, b| a.point.len().cmp(&b.point.len()).then_with(|| a.point.cmp(&b.point)));
    mounts
}

fn statvfs(path: &str) -> Option<(u64, u64)> {
    let c = std::ffi::CString::new(path).ok()?;
    let mut s: libc::statvfs = unsafe { std::mem::zeroed() };
    if unsafe { libc::statvfs(c.as_ptr(), &mut s) } != 0 {
        return None;
    }
    let unit = s.f_frsize as u64;
    Some((unit.saturating_mul(s.f_blocks as u64), unit.saturating_mul(s.f_bavail as u64)))
}

/// by-label names escape odd bytes as \xNN.
fn unescape_label(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        let hex = (b[i] == b'\\' && i + 3 < b.len() && b[i + 1] == b'x')
            .then(|| std::str::from_utf8(&b[i + 2..i + 4]).ok().and_then(|h| u8::from_str_radix(h, 16).ok()))
            .flatten();
        match hex {
            Some(v) => {
                out.push(v);
                i += 4;
            }
            None => {
                out.push(b[i]);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn label_for(source: &Path) -> Option<String> {
    let want = std::fs::canonicalize(source).ok()?;
    std::fs::read_dir("/dev/disk/by-label").ok()?.flatten().take(256).find_map(|e| {
        let target = std::fs::canonicalize(e.path()).ok()?;
        (target == want).then(|| unescape_label(&e.file_name().to_string_lossy())).filter(|s| !s.trim().is_empty())
    })
}

fn removable(source: &Path) -> bool {
    let Some(name) = std::fs::canonicalize(source).ok().and_then(|p| p.file_name().map(|n| n.to_string_lossy().into_owned())) else {
        return false;
    };
    let Ok(sys) = std::fs::canonicalize(PathBuf::from("/sys/class/block").join(&name)) else { return false };
    // A partition's flag lives on its parent disk.
    let disk = if sys.join("partition").exists() { sys.parent().map(Path::to_path_buf) } else { Some(sys) };
    disk.and_then(|d| std::fs::read_to_string(d.join("removable")).ok()).is_some_and(|s| s.trim() == "1")
}

fn under(path: &Path, point: &str) -> bool {
    path.starts_with(point)
}

pub fn list(app_data: &Path) -> Vec<Drive> {
    let Ok(text) = std::fs::read_to_string("/proc/self/mountinfo") else { return Vec::new() };
    let mut out: Vec<Drive> = Vec::new();
    let mut points: Vec<String> = Vec::new();
    for m in dedupe(parse_mountinfo(&text)) {
        let Some((total, free)) = statvfs(&m.point).filter(|(t, _)| *t > 0) else { continue };
        let source = Path::new(&m.source);
        out.push(Drive {
            letter: m.point.clone(),
            label: label_for(source),
            total_bytes: total,
            free_bytes: free,
            removable: removable(source),
            system: m.point == "/",
            app_data: false,
        });
        points.push(m.point);
    }
    // The deepest mount holding the app data owns it.
    let owner = points.iter().enumerate().filter(|(_, p)| under(app_data, p)).max_by_key(|(_, p)| p.len()).map(|(i, _)| i);
    if let Some(i) = owner {
        out[i].app_data = true;
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &str = "\
22 1 259:2 / / rw,relatime shared:1 - ext4 /dev/nvme0n1p2 rw
23 22 0:21 / /proc rw - proc proc rw
24 22 259:1 / /boot/efi rw - vfat /dev/nvme0n1p1 rw
25 22 8:17 / /media/me/My\\040Stick rw - exfat /dev/sdb1 rw
26 22 7:1 / /snap/core/1 ro - squashfs /dev/loop1 ro
27 22 259:2 /home /home rw - ext4 /dev/nvme0n1p2 rw
28 22 0:40 / /tmp rw - tmpfs tmpfs rw
";

    #[test]
    fn keeps_only_disk_mounts() {
        let m = dedupe(parse_mountinfo(SAMPLE));
        let points: Vec<&str> = m.iter().map(|m| m.point.as_str()).collect();
        assert_eq!(points, vec!["/", "/media/me/My Stick"]);
    }

    #[test]
    fn one_drive_per_filesystem() {
        let text = "\
30 1 0:35 /@ / rw,relatime shared:1 - btrfs /dev/nvme0n1p3 rw,subvol=/@
31 30 0:35 /@home /home rw,relatime shared:2 - btrfs /dev/nvme0n1p3 rw,subvol=/@home
32 30 8:1 / /mnt/data rw,relatime shared:3 - ext4 /dev/sda1 rw
33 30 8:1 /shows /srv rw,relatime shared:3 - ext4 /dev/sda1 rw
34 30 8:17 / /mnt/backup rw,relatime shared:4 - xfs /dev/sdb1 rw
35 30 0:36 /@ /var/lib/flatpak rw,relatime shared:5 - btrfs /dev/nvme0n1p3 rw,subvol=/@
36 30 0:35 / /mnt/pool rw,relatime shared:6 - btrfs /dev/nvme0n1p3 rw,subvolid=5
";
        let m = dedupe(parse_mountinfo(text));
        let points: Vec<&str> = m.iter().map(|m| m.point.as_str()).collect();
        // The bind mount at /srv is shorter but shows a subfolder, so the whole-disk mount wins.
        // The btrfs top level at /mnt/pool is the whole filesystem, but `/` keeps the system disk.
        assert_eq!(points, vec!["/", "/mnt/data", "/mnt/backup"]);
    }

    #[test]
    fn decodes_escapes() {
        assert_eq!(unescape("a\\040b\\134c"), "a b\\c");
        assert_eq!(unescape("plain"), "plain");
        assert_eq!(unescape_label("My\\x20Disk"), "My Disk");
        assert_eq!(unescape_label("end\\x2"), "end\\x2");
    }
}
