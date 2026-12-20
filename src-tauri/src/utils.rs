use std::path::{Path, PathBuf};

pub const THUMB_DIR_NAME: &str = ".ruforge_thumbs";
pub const POSTER_FILE: &str = "poster.jpg";

/// Subfolder under `.ruforge_thumbs/` for one media file's poster/sprites.
/// Windows `CreateDirectory` strips trailing dots and spaces; ffmpeg paths must match.
pub fn thumb_subdir_name(stem: &str) -> String {
    let mut s = stem.trim().to_string();
    while s.ends_with('.') || s.ends_with(' ') {
        s.pop();
    }
    if s.is_empty() {
        "unknown".to_string()
    } else {
        s
    }
}

pub fn thumb_dir_for_stem(parent: &Path, stem: &str) -> PathBuf {
    parent.join(THUMB_DIR_NAME).join(thumb_subdir_name(stem))
}

pub const MEDIA_EXTS: &[&str] = &["mp4", "mkv", "webm", "mp3", "m4a", "flac", "opus", "ogg", "wav"];
pub const AUDIO_ONLY_EXTS: &[&str] = &["mp3", "m4a", "flac", "opus", "ogg", "wav"];

/// Top-level bucket dirs that contain per-item subfolders (one media item per subfolder).
pub const ITEM_BUCKET_NAMES: &[&str] = &["Videos", "Music", "Movies", "Shows"];
/// Top-level bucket dir that contains per-playlist subfolders.
pub const PLAYLIST_BUCKET_NAME: &str = "Playlists";
/// All recognized top-level library bucket directory names.
pub const ALL_BUCKET_NAMES: &[&str] = &["Videos", "Music", "Movies", "Shows", "Playlists", "Unsorted"];

pub fn is_item_bucket(name: &str) -> bool {
    ITEM_BUCKET_NAMES.iter().any(|&b| b.eq_ignore_ascii_case(name))
}

pub fn is_playlist_bucket(name: &str) -> bool {
    name.eq_ignore_ascii_case(PLAYLIST_BUCKET_NAME)
}

pub fn is_any_bucket(name: &str) -> bool {
    ALL_BUCKET_NAMES.iter().any(|&b| b.eq_ignore_ascii_case(name))
}

/// Shared sanitizer for item and playlist folder names.
/// Replaces forbidden filesystem chars with space, collapses whitespace,
/// strips trailing dots, caps at 150 chars. Falls back to "media".
pub fn item_folder_name(raw: &str) -> String {
    let s: String = raw
        .trim()
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => ' ',
            c if (c as u32) < 32 => ' ',
            c => c,
        })
        .collect();
    let mut s: String = s.split_whitespace().collect::<Vec<_>>().join(" ");
    while s.ends_with('.') {
        s.pop();
        let trimmed = s.trim_end().to_string();
        s = trimmed;
    }
    // A leading dot makes a hidden folder on Linux, which the gallery scan and export skip.
    // Windows has no such rule, and stripping it there would rename folders users already have.
    let s = if cfg!(windows) {
        s.trim().to_string()
    } else {
        s.trim().trim_start_matches('.').trim().to_string()
    };
    if s.is_empty() {
        return "media".to_string();
    }
    if s.len() > 150 {
        let mut end = 150;
        while end > 0 && !s.is_char_boundary(end) {
            end -= 1;
        }
        let truncated = s[..end].trim().to_string();
        if truncated.is_empty() { "media".to_string() } else { truncated }
    } else {
        s
    }
}

/// yt-dlp may write `{stem}.info.json` or the legacy `{stem}..info.json` double-dot sidecar.
pub fn resolve_info_json_path(parent: &Path, stem: &str) -> Option<PathBuf> {
    let primary = parent.join(format!("{}.info.json", stem));
    if primary.is_file() {
        return Some(primary);
    }
    let double_dot = parent.join(format!("{}..info.json", stem));
    if double_dot.is_file() {
        return Some(double_dot);
    }
    None
}

pub fn duration_from_ytdlp_info_json(video_path: &Path) -> f64 {
    let parent = match video_path.parent() {
        Some(p) => p,
        None => return 0.0,
    };
    let stem = match video_path.file_stem().and_then(|s| s.to_str()) {
        Some(s) => s,
        None => return 0.0,
    };
    let info_path = match resolve_info_json_path(parent, stem) {
        Some(p) => p,
        None => return 0.0,
    };
    let Ok(txt) = std::fs::read_to_string(&info_path) else {
        return 0.0;
    };
    let Ok(json) = serde_json::from_str::<serde_json::Value>(&txt) else {
        return 0.0;
    };
    json["duration"]
        .as_f64()
        .or_else(|| json["duration"].as_u64().map(|u| u as f64))
        .or_else(|| json["duration"].as_i64().map(|i| i as f64))
        .filter(|d| d.is_finite() && *d > 0.0)
        .unwrap_or(0.0)
}

#[inline]
pub fn is_media_ext(ext: &str) -> bool {
    MEDIA_EXTS.iter().any(|m| m.eq_ignore_ascii_case(ext))
}

#[inline]
pub fn is_audio_only_ext(ext: &str) -> bool {
    AUDIO_ONLY_EXTS.contains(&ext.to_ascii_lowercase().as_str())
}

/// Seconds since the epoch the file was added. Many Linux filesystems and mounts report
/// no birth time (or a zero one), which would read as 1970, so modified time stands in.
pub fn added_secs(meta: &std::fs::Metadata) -> u64 {
    let secs = |t: std::io::Result<std::time::SystemTime>| {
        t.ok()
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_secs())
            .filter(|s| *s > 0)
    };
    secs(meta.created()).or_else(|| secs(meta.modified())).unwrap_or(0)
}

/// Sidecar WebVTT next to a media file: `{stem}.vtt` (lang `und`) or `{stem}.{lang}.vtt`.
pub fn vtt_sidecars_for_stem(parent: &Path, stem: &str) -> std::io::Result<Vec<(PathBuf, String)>> {
    let prefix = format!("{stem}.");
    let mut out = Vec::new();
    let read_dir = match std::fs::read_dir(parent) {
        Ok(rd) => rd,
        Err(e) => return Err(e),
    };
    for entry in read_dir {
        let entry = entry?;
        let p = entry.path();
        if !p.is_file() {
            continue;
        }
        if p.extension().and_then(|e| e.to_str()) != Some("vtt") {
            continue;
        }
        let fname = match p.file_name().and_then(|n| n.to_str()) {
            Some(f) => f.to_string(),
            None => continue,
        };
        if fname == format!("{stem}.vtt") {
            out.push((p, "und".to_string()));
            continue;
        }
        if !fname.starts_with(&prefix) || !fname.ends_with(".vtt") {
            continue;
        }
        let lang_part = &fname[prefix.len()..fname.len() - 4];
        if lang_part.is_empty() {
            continue;
        }
        out.push((p, lang_part.to_ascii_lowercase()));
    }
    Ok(out)
}

/// Same ordering as subtitle track pickers: `und` first, then language tag, with YouTube's
/// `{lang}-orig` (the speaker's own words) ahead of its `{lang}` sibling.
pub fn sort_vtt_sidecars_lang_first(pairs: &mut Vec<(PathBuf, String)>) {
    pairs.sort_by(|a, b| {
        let rank = |l: &str| -> u8 {
            if l == "und" {
                0
            } else {
                1
            }
        };
        let base = |l: &str| l.strip_suffix("-orig").unwrap_or(l).to_string();
        let orig_first = |l: &str| u8::from(!l.ends_with("-orig"));
        rank(a.1.as_str())
            .cmp(&rank(b.1.as_str()))
            .then_with(|| base(&a.1).cmp(&base(&b.1)))
            .then_with(|| orig_first(&a.1).cmp(&orig_first(&b.1)))
    });
}

fn vtt_has_youtube_word_timing(path: &Path) -> bool {
    use std::io::Read;
    let mut head = Vec::with_capacity(64 * 1024);
    let Ok(file) = std::fs::File::open(path) else { return false };
    if file.take(64 * 1024).read_to_end(&mut head).is_err() {
        return false;
    }
    let text = String::from_utf8_lossy(&head);
    text.match_indices('<').any(|(i, _)| {
        let tag = text[i + 1..].split('>').next().unwrap_or("");
        tag.len() >= 9 && tag.contains(':') && tag.contains('.') && tag.chars().all(|c| c.is_ascii_digit() || c == ':' || c == '.')
    })
}

/// YouTube writes `{lang}` as a machine rewrite of `{lang}-orig` when it auto-translates a video
/// into its own language; the rewrite paraphrases the speaker. Drop it when the original is present.
/// Uploaded captions carry no word timing, so they are kept.
pub fn drop_youtube_rewritten_vtt_sidecars(pairs: &mut Vec<(PathBuf, String)>) {
    let origs: std::collections::HashSet<String> = pairs
        .iter()
        .filter_map(|(_, l)| l.strip_suffix("-orig").map(str::to_string))
        .collect();
    pairs.retain(|(p, l)| !(origs.contains(l) && vtt_has_youtube_word_timing(p)));
}

/// One representative path for gallery metadata (matches first track order from [`vtt_sidecars_for_stem`]).
pub fn primary_vtt_sidecar(parent: &Path, stem: &str) -> Option<PathBuf> {
    let mut pairs = vtt_sidecars_for_stem(parent, stem).ok()?;
    drop_youtube_rewritten_vtt_sidecars(&mut pairs);
    if pairs.is_empty() {
        return None;
    }
    sort_vtt_sidecars_lang_first(&mut pairs);
    pairs.into_iter().next().map(|(p, _)| p)
}

/// Copy is only a fallback for a move to another filesystem (EXDEV, ERROR_NOT_SAME_DEVICE). Any
/// other rename failure (file in use, access denied) must surface, or the copy lands while the
/// source stays and the library ends up with two files.
fn rename_or_cross_device(src: &Path, dest: &Path) -> Result<bool, String> {
    match std::fs::rename(src, dest) {
        Ok(()) => Ok(true),
        Err(e) if e.kind() == std::io::ErrorKind::CrossesDevices => Ok(false),
        Err(e) => Err(format!("move {}: {}", src.display(), e)),
    }
}

/// Rename, or copy then delete when the target is on another filesystem. The source is removed
/// only after the copy fully landed; a failed copy is cleaned up unless the destination was
/// already there.
pub fn move_file(src: &Path, dest: &Path) -> Result<(), String> {
    if let Some(parent) = dest.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    if rename_or_cross_device(src, dest)? {
        return Ok(());
    }
    let existed = dest.symlink_metadata().is_ok();
    if let Err(e) = std::fs::copy(src, dest) {
        if !existed {
            let _ = std::fs::remove_file(dest);
        }
        return Err(format!("copy {}: {}", src.display(), e));
    }
    std::fs::remove_file(src).map_err(|e| {
        // The source is still whole, so drop the copy rather than leave a duplicate behind.
        if !existed {
            let _ = std::fs::remove_file(dest);
        }
        e.to_string()
    })
}

/// Directory version of [`move_file`], with the same rule: the source goes only after a full copy.
pub fn move_dir(src: &Path, dest: &Path) -> Result<(), String> {
    if rename_or_cross_device(src, dest)? {
        return Ok(());
    }
    let existed = dest.symlink_metadata().is_ok();
    if let Err(e) = copy_dir_all(src, dest) {
        if !existed {
            let _ = std::fs::remove_dir_all(dest);
        }
        return Err(format!("copy {}: {}", src.display(), e));
    }
    std::fs::remove_dir_all(src).map_err(|e| e.to_string())
}

/// Symlinks are copied as files, so a link to a folder fails the copy instead of being walked.
fn copy_dir_all(src: &Path, dest: &Path) -> std::io::Result<()> {
    std::fs::create_dir_all(dest)?;
    for entry in std::fs::read_dir(src)? {
        let entry = entry?;
        let dest_path = dest.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_dir_all(&entry.path(), &dest_path)?;
        } else {
            std::fs::copy(entry.path(), &dest_path)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod move_tests {
    use super::{move_dir, move_file};

    fn temp_dir(tag: &str) -> std::path::PathBuf {
        let d = std::env::temp_dir().join(format!("ruforge-move-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn moves_file_and_dir() {
        let d = temp_dir("ok");
        std::fs::write(d.join("a.mp4"), b"x").unwrap();
        move_file(&d.join("a.mp4"), &d.join("sub").join("b.mp4")).unwrap();
        assert!(!d.join("a.mp4").exists());
        assert_eq!(std::fs::read(d.join("sub").join("b.mp4")).unwrap(), b"x");

        std::fs::create_dir_all(d.join("t").join("inner")).unwrap();
        std::fs::write(d.join("t").join("inner").join("p.jpg"), b"y").unwrap();
        move_dir(&d.join("t"), &d.join("t2")).unwrap();
        assert!(!d.join("t").exists());
        assert!(d.join("t2").join("inner").join("p.jpg").is_file());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn failed_move_keeps_source() {
        let d = temp_dir("fail");
        std::fs::write(d.join("a.mp4"), b"x").unwrap();
        // A file where the parent folder should be makes both rename and copy fail.
        std::fs::write(d.join("blocker"), b"").unwrap();
        assert!(move_file(&d.join("a.mp4"), &d.join("blocker").join("b.mp4")).is_err());
        assert!(d.join("a.mp4").is_file());
        assert!(move_dir(&d.join("missing"), &d.join("t2")).is_err());
        assert!(!d.join("t2").exists());
        let _ = std::fs::remove_dir_all(&d);
    }
}

#[cfg(test)]
mod thumb_subdir_tests {
    use super::{thumb_dir_for_stem, thumb_subdir_name};
    use std::path::Path;

    #[test]
    fn thumb_subdir_strips_trailing_dots_for_windows_create_dir() {
        assert_eq!(
            thumb_subdir_name("Firing the WRONG Calibers.."),
            "Firing the WRONG Calibers"
        );
    }

    #[test]
    fn thumb_dir_for_stem_matches_sanitized_folder() {
        let parent = Path::new(r"C:\Videos\Item..#");
        assert_eq!(
            thumb_dir_for_stem(parent, "Firing the WRONG Calibers.."),
            parent.join(".ruforge_thumbs").join("Firing the WRONG Calibers")
        );
    }
}
