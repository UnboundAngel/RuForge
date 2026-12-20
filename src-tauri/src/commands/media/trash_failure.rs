use std::path::Path;

/// Marks a delete that failed because the file's drive has no usable trash. The UI keys on it.
#[cfg(not(windows))]
pub(super) const NO_TRASH_PREFIX: &str = "NO_TRASH: ";

pub(super) fn describe_trash_error(path: &Path, err: &trash::Error) -> String {
    #[cfg(all(unix, not(target_os = "macos")))]
    if let trash::Error::FileSystem { path: failed, source } = err {
        let home_trash = crate::commands::recently_deleted::freedesktop::trash_home();
        if is_unusable_trash(failed, source, home_trash.as_deref()) {
            return format!(
                "{NO_TRASH_PREFIX}{}: this drive has no trash RuForge can use, so the file was not deleted ({}: {source})",
                path.display(),
                failed.display()
            );
        }
    }
    format!("{}: {err}", path.display())
}

/// A trash dir the user cannot create or write (a FAT/NTFS mount without user write, a
/// root-owned topdir, a read-only drive) leaves the file in place. A permission error on the
/// file itself is a different problem and keeps its raw message.
#[cfg(all(unix, not(target_os = "macos")))]
fn is_unusable_trash(failed: &Path, err: &std::io::Error, home_trash: Option<&Path>) -> bool {
    let in_trash = home_trash.is_some_and(|h| failed.starts_with(h))
        || failed.components().any(|c| {
            c.as_os_str()
                .to_str()
                .is_some_and(|s| s == ".Trash" || s.starts_with(".Trash-"))
        });
    match err.raw_os_error() {
        Some(libc::EROFS | libc::EXDEV) => true,
        Some(libc::EACCES | libc::EPERM) => in_trash,
        _ => false,
    }
}

/// The error for a media file that is still on disk after trashing it and its sidecars.
pub(super) fn still_on_disk_error(video_file_path: &Path, warnings: &[String]) -> String {
    #[cfg(windows)]
    {
        warnings
            .iter()
            .find(|w| {
                let lower = w.to_ascii_lowercase();
                lower.contains("being used by another process") || lower.contains("os error 32")
            })
            .cloned()
            .unwrap_or_else(|| {
                format!(
                    "{}: file is still on disk after trash (being used by another process)",
                    video_file_path.display()
                )
            })
    }
    #[cfg(not(windows))]
    {
        let own = format!("{}: ", video_file_path.display());
        let own_prefixed = format!("{NO_TRASH_PREFIX}{own}");
        warnings
            .iter()
            .find(|w| w.starts_with(&own_prefixed) || w.starts_with(&own))
            .or_else(|| warnings.iter().find(|w| w.starts_with(NO_TRASH_PREFIX)))
            .cloned()
            .unwrap_or_else(|| format!("{own}file is still on disk after trash"))
    }
}

#[cfg(all(test, unix, not(target_os = "macos")))]
mod tests {
    use super::*;
    use std::io::Error;

    #[test]
    fn unusable_trash_covers_trash_dirs_and_read_only_drives() {
        let home = Path::new("/home/angel/.local/share/Trash");
        let eacces = || Error::from_raw_os_error(libc::EACCES);
        assert!(is_unusable_trash(Path::new("/.Trash-1000"), &eacces(), Some(home)));
        assert!(is_unusable_trash(Path::new("/mnt/d/.Trash/1000/files"), &eacces(), Some(home)));
        assert!(is_unusable_trash(&home.join("info/a.trashinfo"), &eacces(), Some(home)));
        assert!(is_unusable_trash(
            Path::new("/media/usb/clip.mkv"),
            &Error::from_raw_os_error(libc::EROFS),
            Some(home)
        ));
        assert!(is_unusable_trash(
            Path::new("/media/usb/clip.mkv"),
            &Error::from_raw_os_error(libc::EXDEV),
            None
        ));
        assert!(!is_unusable_trash(Path::new("/media/usb/clip.mkv"), &eacces(), Some(home)));
        assert!(!is_unusable_trash(
            Path::new("/.Trash-1000"),
            &Error::from_raw_os_error(libc::ENOSPC),
            Some(home)
        ));
    }

    #[test]
    fn describe_marks_no_trash_and_keeps_other_errors_raw() {
        let media = Path::new("/media/usb/clip.mkv");
        let no_trash = trash::Error::FileSystem {
            path: "/media/usb/.Trash-1000".into(),
            source: Error::from_raw_os_error(libc::EACCES),
        };
        let msg = describe_trash_error(media, &no_trash);
        assert!(msg.starts_with("NO_TRASH: /media/usb/clip.mkv: "), "{msg}");
        let other = trash::Error::Unknown { description: "boom".into() };
        assert!(describe_trash_error(media, &other).starts_with("/media/usb/clip.mkv: "));
    }

    #[test]
    fn still_on_disk_prefers_the_media_warning_then_no_trash() {
        let media = Path::new("/m/clip.mkv");
        let sidecar_no_trash = "NO_TRASH: /m/clip.jpg: no trash".to_string();
        let media_raw = "/m/clip.mkv: boom".to_string();
        assert_eq!(
            still_on_disk_error(media, &[sidecar_no_trash.clone(), media_raw.clone()]),
            media_raw
        );
        assert_eq!(still_on_disk_error(media, &[sidecar_no_trash.clone()]), sidecar_no_trash);
        let generic = still_on_disk_error(media, &[]);
        assert_eq!(generic, "/m/clip.mkv: file is still on disk after trash");
        assert!(!generic.contains("another process"));
    }
}
