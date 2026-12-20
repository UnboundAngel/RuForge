//! Whether the volume a Unix path lives on is mounted right now. A path on an unplugged drive or
//! an unmounted disk resolves through `/`, which is always there, so the root alone says nothing.

use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};

/// Where desktops and admins mount extra volumes, as `<base>/<label>` or `<base>/<user>/<label>`.
const VOLUME_BASES: &[&str] = &["/media", "/run/media", "/mnt", "/Volumes"];

/// fstab and mountinfo escape space, tab, newline and backslash in paths as 3-digit octal (`\040`).
pub(crate) fn unescape_octal(field: &str) -> String {
    let bytes = field.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'\\' && i + 3 < bytes.len() {
            let oct = std::str::from_utf8(&bytes[i + 1..i + 4])
                .ok()
                .filter(|s| s.bytes().all(|b| (b'0'..=b'7').contains(&b)))
                .and_then(|s| u8::from_str_radix(s, 8).ok());
            if let Some(v) = oct {
                out.push(v);
                i += 4;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Mount points fstab declares, minus `/` (always there) and swap.
fn fstab_mount_points(text: &str) -> Vec<PathBuf> {
    text.lines()
        .filter(|line| !line.trim_start().starts_with('#'))
        .filter_map(|line| line.split_whitespace().nth(1))
        .map(|point| PathBuf::from(unescape_octal(point)))
        .filter(|point| point.is_absolute() && point.parent().is_some())
        .collect()
}

/// Folders that must be live mounts for `path` to be reachable. Each group is met when any one of
/// its folders is mounted: `/media/<x>/...` is either a label or a user folder holding labels.
fn required_mounts(path: &Path, fstab: &[PathBuf]) -> Vec<Vec<PathBuf>> {
    let mut groups: Vec<Vec<PathBuf>> = fstab.iter().filter(|point| path.starts_with(point)).map(|p| vec![p.clone()]).collect();
    for base in VOLUME_BASES {
        let Ok(rest) = path.strip_prefix(base) else { continue };
        let names: Vec<_> = rest.components().take(2).collect();
        // The file itself is never its own volume.
        let depth = names.len().min(rest.components().count().saturating_sub(1));
        let candidates: Vec<PathBuf> =
            (1..=depth).map(|n| names[..n].iter().fold(PathBuf::from(base), |dir, c| dir.join(c))).collect();
        groups.push(candidates);
    }
    groups
}

fn is_mount_point(dir: &Path) -> bool {
    let Some(parent) = dir.parent() else { return true };
    match (std::fs::metadata(dir), std::fs::metadata(parent)) {
        (Ok(d), Ok(p)) => d.is_dir() && d.dev() != p.dev(),
        _ => false,
    }
}

fn mounted_with(path: &Path, fstab: &[PathBuf], is_mount: impl Fn(&Path) -> bool) -> bool {
    required_mounts(path, fstab).iter().all(|group| group.iter().any(|dir| is_mount(dir)))
}

/// False for a path whose drive or share is not mounted. A bind mount of the same filesystem reads
/// as not mounted, which only ever errs toward keeping a path as it is.
pub(crate) fn volume_mounted(path: &Path) -> bool {
    let fstab = std::fs::read_to_string("/etc/fstab").map(|t| fstab_mount_points(&t)).unwrap_or_default();
    mounted_with(path, &fstab, is_mount_point)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn paths(list: &[&str]) -> Vec<PathBuf> {
        list.iter().map(PathBuf::from).collect()
    }

    #[test]
    fn unescape_handles_all_octal_forms() {
        assert_eq!(unescape_octal("/a\\040b\\011c\\012d\\134e"), "/a b\tc\nd\\e");
        assert_eq!(unescape_octal("/x\\089y"), "/x\\089y");
        assert_eq!(unescape_octal("/end\\04"), "/end\\04");
        assert_eq!(unescape_octal("/x\\777y"), "/x\\777y");
    }

    #[test]
    fn fstab_lists_real_mount_points() {
        let text = "# <fs> <point>\nUUID=1 / ext4 defaults 0 1\nUUID=2 /mnt/My\\040Disk ntfs3 nofail 0 0\n\
                    /swapfile none swap sw 0 0\n  # UUID=3 /old ext4\nUUID=4 /home ext4 defaults 0 2\n";
        assert_eq!(fstab_mount_points(text), paths(&["/mnt/My Disk", "/home"]));
    }

    #[test]
    fn removable_volumes_need_their_label_or_user_folder_mounted() {
        let p = Path::new("/media/u/USB/Album/a.mp3");
        assert_eq!(required_mounts(p, &[]), vec![paths(&["/media/u", "/media/u/USB"])]);
        assert_eq!(required_mounts(Path::new("/mnt/disk/a.mp3"), &[]), vec![paths(&["/mnt/disk"])]);
        assert_eq!(required_mounts(Path::new("/home/u/Music/a.mp3"), &[]), Vec::<Vec<PathBuf>>::new());
    }

    #[test]
    fn every_fstab_mount_above_the_path_is_required() {
        let fstab = paths(&["/home", "/data", "/home/u/Shared"]);
        let groups = required_mounts(Path::new("/home/u/Shared/a.mp3"), &fstab);
        assert_eq!(groups, vec![paths(&["/home"]), paths(&["/home/u/Shared"])]);
    }

    #[test]
    fn mounted_only_when_every_group_is_met() {
        let fstab = paths(&["/data"]);
        let live = |mounted: &'static [&'static str]| move |d: &Path| mounted.iter().any(|m| d == Path::new(m));
        assert!(mounted_with(Path::new("/media/u/USB/a.mp3"), &[], live(&["/media/u/USB"])));
        assert!(mounted_with(Path::new("/media/USB/Album/a.mp3"), &[], live(&["/media/USB"])));
        assert!(!mounted_with(Path::new("/media/u/USB/a.mp3"), &[], live(&[])));
        assert!(!mounted_with(Path::new("/data/Music/a.mp3"), &fstab, live(&[])));
        assert!(mounted_with(Path::new("/data/Music/a.mp3"), &fstab, live(&["/data"])));
        assert!(mounted_with(Path::new("/home/u/a.mp3"), &fstab, live(&[])));
    }

    #[test]
    fn spots_real_mount_points() {
        assert!(is_mount_point(Path::new("/")));
        let plain = std::env::temp_dir().join(format!("rf-mount-plain-{}", std::process::id()));
        std::fs::create_dir_all(&plain).unwrap();
        assert!(!is_mount_point(&plain));
        assert!(!is_mount_point(&plain.join("missing")));
        let _ = std::fs::remove_dir_all(&plain);
    }
}
