use std::collections::HashSet;
use std::os::unix::fs::{MetadataExt, PermissionsExt};
use std::path::{Component, Path, PathBuf};

use super::TrashIndex;
use crate::commands::mount_points::unescape_octal;

/// Caps keep the list load cheap on a machine with many mounts or a huge trash.
const MAX_MOUNTS: usize = 512;
const MAX_INFO_FILES_PER_TRASH: usize = 20_000;

/// Filesystems that never hold user media, so their trash dirs are not worth a stat.
const PSEUDO_FS_TYPES: &[&str] = &[
    "autofs", "binfmt_misc", "bpf", "cgroup", "cgroup2", "configfs", "debugfs", "devpts",
    "devtmpfs", "efivarfs", "fusectl", "fuse.gvfsd-fuse", "fuse.portal", "fuse.snapfuse",
    "hugetlbfs", "mqueue", "nsfs", "overlay", "proc", "pstore", "ramfs", "rpc_pipefs",
    "securityfs", "selinuxfs", "squashfs", "sysfs", "tmpfs", "tracefs",
];

impl TrashIndex {
    /// Scans the home trash plus the per-mount trash of every mount that holds one of `paths`.
    /// Other mounts are skipped so a list load never touches unrelated drives.
    pub(super) fn scan_freedesktop<'a>(&mut self, paths: impl IntoIterator<Item = &'a str>) {
        if let Some(home) = trash_home() {
            let base = home.parent().map(Path::to_path_buf).unwrap_or_default();
            self.scan_trash_dir(&home, &base, TrashScope::Home);
        }
        let mountinfo = std::fs::read_to_string("/proc/self/mountinfo").unwrap_or_default();
        let mounts = mount_points_from_mountinfo(&mountinfo);
        let mut topdirs: HashSet<&Path> = HashSet::new();
        for p in paths {
            if let Some(topdir) = topdir_for(Path::new(p), &mounts) {
                topdirs.insert(topdir);
            }
        }
        // SAFETY: getuid has no preconditions and cannot fail.
        let uid = unsafe { libc::getuid() };
        for topdir in topdirs {
            for trash in topdir_trash_dirs(topdir, uid) {
                self.scan_trash_dir(&trash, topdir, TrashScope::Mount);
            }
        }
    }

    fn scan_trash_dir(&mut self, trash: &Path, base: &Path, scope: TrashScope) {
        let info_dir = trash.join("info");
        let files_dir = trash.join("files");
        let Ok(entries) = std::fs::read_dir(&info_dir) else {
            return;
        };
        for entry in entries.flatten().take(MAX_INFO_FILES_PER_TRASH) {
            if !entry.file_type().is_ok_and(|t| t.is_file()) {
                continue;
            }
            let info_path = entry.path();
            if !info_path.extension().is_some_and(|e| e == "trashinfo") {
                continue;
            }
            let Ok(raw) = std::fs::read_to_string(&info_path) else {
                continue;
            };
            let Some(path_line) = raw.lines().find(|l| l.starts_with("Path=")) else {
                continue;
            };
            let stored = percent_decode_trash_path(path_line.trim_start_matches("Path=").trim());
            let Some(original) = resolve_trashinfo_path(&stored, base, scope) else {
                continue;
            };
            let Some(stem) = info_path.file_stem().and_then(|s| s.to_str()) else {
                continue;
            };
            let content = files_dir.join(stem);
            // A symlink planted in files/ would make restore move the link target into place.
            let real_content = std::fs::symlink_metadata(&content)
                .is_ok_and(|m| m.file_type().is_file() || m.file_type().is_dir());
            if !real_content {
                continue;
            }
            let key = Self::path_key(&original);
            match scope {
                TrashScope::Home => {
                    self.pairs.insert(key, (content, Some(info_path)));
                }
                // Anyone who can write to a removable drive can drop a trash dir on it, so a
                // mount entry never replaces one from the home trash.
                TrashScope::Mount => {
                    self.pairs.entry(key).or_insert((content, Some(info_path)));
                }
            }
        }
    }
}

/// Which trash an info file came from. The home trash is the user's own; a per-mount trash
/// lives on a filesystem others may write to, so its `Path=` must stay inside that mount.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum TrashScope {
    Home,
    Mount,
}

/// The freedesktop spec stores `Path=` URL-escaped, so a file named `My Song.mp3` reads back as
/// `My%20Song.mp3`.
fn percent_decode_trash_path(raw: &str) -> String {
    let bytes = raw.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            let hex = std::str::from_utf8(&bytes[i + 1..i + 3])
                .ok()
                .and_then(|h| u8::from_str_radix(h, 16).ok());
            if let Some(v) = hex {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

pub(crate) fn trash_home() -> Option<PathBuf> {
    std::env::var_os("XDG_DATA_HOME")
        .map(PathBuf::from)
        .map(|p| p.join("Trash"))
        .or_else(|| {
            dirs::home_dir().map(|h| h.join(".local/share/Trash"))
        })
}

/// Per the spec a relative `Path=` is relative to the dir the trash lives in (the mount's
/// topdir, or `$XDG_DATA_HOME` for the home trash). `..` is refused, and a per-mount entry
/// with an absolute path must point inside its own topdir, so an info file on a shared drive
/// cannot claim a file elsewhere.
fn resolve_trashinfo_path(stored: &str, base: &Path, scope: TrashScope) -> Option<PathBuf> {
    let stored = Path::new(stored);
    if stored.as_os_str().is_empty()
        || stored.components().any(|c| {
            !matches!(c, Component::Normal(_) | Component::CurDir | Component::RootDir)
        })
    {
        return None;
    }
    if !stored.is_absolute() {
        return Some(base.join(stored));
    }
    if scope == TrashScope::Mount && !stored.starts_with(base) {
        return None;
    }
    Some(stored.to_path_buf())
}

/// Mount points from `/proc/self/mountinfo` text, minus pseudo filesystems.
fn mount_points_from_mountinfo(text: &str) -> Vec<PathBuf> {
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for line in text.lines().take(MAX_MOUNTS) {
        let fields: Vec<&str> = line.split_whitespace().collect();
        let Some(mount_point) = fields.get(4) else {
            continue;
        };
        let Some(sep) = fields.iter().skip(6).position(|f| *f == "-") else {
            continue;
        };
        let Some(fs_type) = fields.get(6 + sep + 1) else {
            continue;
        };
        if PSEUDO_FS_TYPES.contains(fs_type) {
            continue;
        }
        let path = PathBuf::from(unescape_octal(mount_point));
        if path.is_absolute() && seen.insert(path.clone()) {
            out.push(path);
        }
    }
    out
}

/// The deepest mount containing `path`, which is where the trash crate puts its per-mount trash.
fn topdir_for<'m>(path: &Path, mounts: &'m [PathBuf]) -> Option<&'m Path> {
    mounts
        .iter()
        .filter(|m| path.starts_with(m))
        .max_by_key(|m| m.components().count())
        .map(PathBuf::as_path)
}

/// `$topdir/.Trash/$uid` (only when `.Trash` is a real sticky dir) and `$topdir/.Trash-$uid`,
/// each only when it is a real dir owned by `uid`. Symlinks are never followed.
fn topdir_trash_dirs(topdir: &Path, uid: u32) -> Vec<PathBuf> {
    const S_ISVTX: u32 = 0o1000;
    let owned_dir = |p: &Path| {
        std::fs::symlink_metadata(p).is_ok_and(|m| m.file_type().is_dir() && m.uid() == uid)
    };
    let mut out = Vec::new();
    let shared = topdir.join(".Trash");
    let shared_ok = std::fs::symlink_metadata(&shared)
        .is_ok_and(|m| m.file_type().is_dir() && m.permissions().mode() & S_ISVTX != 0);
    if shared_ok {
        let mine = shared.join(uid.to_string());
        if owned_dir(&mine) {
            out.push(mine);
        }
    }
    let own = topdir.join(format!(".Trash-{uid}"));
    if owned_dir(&own) {
        out.push(own);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn trashinfo_path_decodes_escapes() {
        assert_eq!(
            percent_decode_trash_path("/home/angel/Music/My%20Song%20%C3%A9.mp3"),
            "/home/angel/Music/My Song \u{e9}.mp3"
        );
        assert_eq!(percent_decode_trash_path("/tmp/100%"), "/tmp/100%");
    }

    #[test]
    fn trashinfo_path_resolves_against_topdir() {
        let base = Path::new("/media/angel/Data");
        let mount = TrashScope::Mount;
        assert_eq!(
            resolve_trashinfo_path("/home/angel/a.mkv", Path::new("/home/angel/.local/share"), TrashScope::Home),
            Some(PathBuf::from("/home/angel/a.mkv"))
        );
        assert_eq!(resolve_trashinfo_path("/home/angel/a.mkv", base, mount), None);
        assert_eq!(
            resolve_trashinfo_path("/media/angel/Data/a.mkv", base, mount),
            Some(PathBuf::from("/media/angel/Data/a.mkv"))
        );
        assert_eq!(resolve_trashinfo_path("/media/angel/DataX/a.mkv", base, mount), None);
        assert_eq!(resolve_trashinfo_path("/media/angel/Data/../x", base, mount), None);
        assert_eq!(
            resolve_trashinfo_path("/home/angel/../root/x", Path::new("/home"), TrashScope::Home),
            None
        );
        let decoded = percent_decode_trash_path("Videos/My%20Clip/clip.mkv");
        assert_eq!(
            resolve_trashinfo_path(&decoded, base, mount),
            Some(PathBuf::from("/media/angel/Data/Videos/My Clip/clip.mkv"))
        );
        assert_eq!(resolve_trashinfo_path("../etc/passwd", base, mount), None);
        assert_eq!(resolve_trashinfo_path("a/../../b", base, mount), None);
        assert_eq!(resolve_trashinfo_path("", base, mount), None);
    }

    const MOUNTINFO: &str = "\
26 31 0:24 / /proc rw,nosuid shared:13 - proc proc rw
31 1 259:5 / / rw,relatime shared:1 - ext4 /dev/nvme0n1p5 rw
29 31 0:26 / /run rw,nosuid shared:5 - tmpfs tmpfs rw
90 31 259:7 / /media/angel/Windows\\040Data rw,nosuid shared:60 master:1 - fuseblk /dev/nvme0n1p3 rw,user_id=0
91 31 259:8 / /mnt/back\\134slash rw - ext4 /dev/sdb1 rw
92 31 7:1 / /snap/core/1 ro - squashfs /dev/loop1 ro
93 31 0:80 / /run/user/1000/doc rw - fuse.portal portal rw
94 31 259:9 / /home rw - ext4 /dev/sdc1 rw
garbage line
";

    #[test]
    fn mountinfo_parses_escapes_and_skips_pseudo_fs() {
        let mounts = mount_points_from_mountinfo(MOUNTINFO);
        assert_eq!(
            mounts,
            vec![
                PathBuf::from("/"),
                PathBuf::from("/media/angel/Windows Data"),
                PathBuf::from("/mnt/back\\slash"),
                PathBuf::from("/home"),
            ]
        );
    }

    #[test]
    fn topdir_is_the_deepest_containing_mount() {
        let mounts = mount_points_from_mountinfo(MOUNTINFO);
        assert_eq!(
            topdir_for(Path::new("/media/angel/Windows Data/Videos/a.mkv"), &mounts),
            Some(Path::new("/media/angel/Windows Data"))
        );
        assert_eq!(topdir_for(Path::new("/home/angel/a.mkv"), &mounts), Some(Path::new("/home")));
        assert_eq!(
            topdir_for(Path::new("/media/angel/Windows DataX/a.mkv"), &mounts),
            Some(Path::new("/"))
        );
    }

    #[test]
    fn topdir_trash_needs_real_owned_dirs() {
        let dir = tempfile::tempdir().unwrap();
        let top = dir.path();
        let uid = unsafe { libc::getuid() };
        assert!(topdir_trash_dirs(top, uid).is_empty());

        std::fs::create_dir(top.join(format!(".Trash-{uid}"))).unwrap();
        assert_eq!(topdir_trash_dirs(top, uid), vec![top.join(format!(".Trash-{uid}"))]);
        assert!(topdir_trash_dirs(top, uid.wrapping_add(1)).is_empty());

        std::fs::create_dir_all(top.join(".Trash").join(uid.to_string())).unwrap();
        assert_eq!(topdir_trash_dirs(top, uid).len(), 1, "non-sticky .Trash must be ignored");
        std::fs::set_permissions(top.join(".Trash"), std::fs::Permissions::from_mode(0o1777))
            .unwrap();
        assert_eq!(
            topdir_trash_dirs(top, uid),
            vec![top.join(".Trash").join(uid.to_string()), top.join(format!(".Trash-{uid}"))]
        );
    }

    #[test]
    fn symlinked_trash_dirs_are_ignored() {
        let dir = tempfile::tempdir().unwrap();
        let real = dir.path().join("real");
        std::fs::create_dir_all(real.join("1")).unwrap();
        let top = dir.path().join("top");
        std::fs::create_dir(&top).unwrap();
        let uid = unsafe { libc::getuid() };
        std::os::unix::fs::symlink(&real, top.join(".Trash")).unwrap();
        std::os::unix::fs::symlink(&real, top.join(format!(".Trash-{uid}"))).unwrap();
        assert!(topdir_trash_dirs(&top, uid).is_empty());
    }

    #[test]
    fn scan_maps_relative_and_absolute_paths_to_trashed_content() {
        let dir = tempfile::tempdir().unwrap();
        let top = dir.path();
        let trash = top.join(".Trash-1000");
        std::fs::create_dir_all(trash.join("info")).unwrap();
        std::fs::create_dir_all(trash.join("files")).unwrap();
        std::fs::write(trash.join("files/clip.mkv"), b"v").unwrap();
        std::fs::write(
            trash.join("info/clip.mkv.trashinfo"),
            "[Trash Info]\nPath=Videos/My%20Clip/clip.mkv\nDeletionDate=2026-01-01T00:00:00\n",
        )
        .unwrap();
        std::fs::write(trash.join("files/song.mp3"), b"a").unwrap();
        std::fs::write(
            trash.join("info/song.mp3.trashinfo"),
            "[Trash Info]\nPath=/elsewhere/song.mp3\n",
        )
        .unwrap();
        std::fs::write(trash.join("info/gone.mkv.trashinfo"), "[Trash Info]\nPath=gone.mkv\n")
            .unwrap();
        std::fs::write(trash.join("files/inside.mkv"), b"i").unwrap();
        std::fs::write(
            trash.join("info/inside.mkv.trashinfo"),
            format!("[Trash Info]\nPath={}\n", top.join("inside.mkv").display()),
        )
        .unwrap();
        std::os::unix::fs::symlink("/etc/passwd", trash.join("files/link.mkv")).unwrap();
        std::fs::write(trash.join("info/link.mkv.trashinfo"), "[Trash Info]\nPath=link.mkv\n")
            .unwrap();

        let mut index = TrashIndex::default();
        index.scan_trash_dir(&trash, top, TrashScope::Mount);
        assert_eq!(index.pairs.len(), 2);
        let (content, info) = index.pair(&top.join("Videos/My Clip/clip.mkv")).unwrap();
        assert_eq!(content, trash.join("files/clip.mkv"));
        assert_eq!(info, Some(trash.join("info/clip.mkv.trashinfo")));
        assert!(index.contains(&top.join("inside.mkv")));
        assert!(!index.contains(Path::new("/elsewhere/song.mp3")), "mount trash left its topdir");
        assert!(!index.contains(&top.join("link.mkv")), "symlinked content must be skipped");
    }

    #[test]
    fn mount_trash_never_replaces_a_home_trash_entry() {
        let dir = tempfile::tempdir().unwrap();
        let top = dir.path();
        let make = |name: &str, body: &[u8]| {
            let trash = top.join(name);
            std::fs::create_dir_all(trash.join("info")).unwrap();
            std::fs::create_dir_all(trash.join("files")).unwrap();
            std::fs::write(trash.join("files/a.mkv"), body).unwrap();
            std::fs::write(trash.join("info/a.mkv.trashinfo"), "[Trash Info]\nPath=a.mkv\n")
                .unwrap();
            trash
        };
        let home = make("home", b"h");
        let mount = make(".Trash-1000", b"m");

        let mut index = TrashIndex::default();
        index.scan_trash_dir(&home, top, TrashScope::Home);
        index.scan_trash_dir(&mount, top, TrashScope::Mount);
        let (content, _) = index.pair(&top.join("a.mkv")).unwrap();
        assert_eq!(content, home.join("files/a.mkv"));
    }

    #[test]
    fn restore_moves_mount_trash_entry_back_in_place() {
        let dir = tempfile::tempdir().unwrap();
        let top = dir.path();
        let trash = top.join(".Trash-1000");
        std::fs::create_dir_all(trash.join("info")).unwrap();
        std::fs::create_dir_all(trash.join("files")).unwrap();
        std::fs::write(trash.join("files/clip.mkv"), b"v").unwrap();
        let info = trash.join("info/clip.mkv.trashinfo");
        std::fs::write(&info, "[Trash Info]\nPath=Videos/clip.mkv\n").unwrap();

        let mut index = TrashIndex::default();
        index.scan_trash_dir(&trash, top, TrashScope::Mount);
        let original = top.join("Videos/clip.mkv");
        super::super::restore_path_from_trash(&original, &index).unwrap();
        assert_eq!(std::fs::read(&original).unwrap(), b"v");
        assert!(!trash.join("files/clip.mkv").exists());
        assert!(!info.exists());
    }
}
