//! Input checks for the dev-only Bug screenshots commands. JS sends file names and batch ids, never
//! paths; everything that reaches the disk is validated here first. Std only so the harness crate
//! (`src-tauri/test-harness/dev-captures`) can run it.

use std::path::{Path, PathBuf};

pub const MAX_NAME_LEN: usize = 180;
pub const MAX_PNG_BYTES: usize = 64 * 1024 * 1024;
pub const BOTH: &[Kind] = &[Kind::Png, Kind::Mp4];
pub const PNG: &[Kind] = &[Kind::Png];

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Kind {
    Png,
    Mp4,
}

impl Kind {
    fn ext(self) -> &'static str {
        match self {
            Kind::Png => "png",
            Kind::Mp4 => "mp4",
        }
    }
}

const RESERVED: &[&str] = &[
    "con", "prn", "aux", "nul", "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8",
    "com9", "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9",
];

fn check_name(name: &str, kinds: &[Kind]) -> Result<(), String> {
    if name.is_empty() || name.len() > MAX_NAME_LEN {
        return Err("bad capture name length".into());
    }
    if name.starts_with('.') || name.contains("..") || name.ends_with(' ') || name.ends_with('.') {
        return Err("bad capture name".into());
    }
    if name
        .chars()
        .any(|c| c.is_control() || matches!(c, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|'))
    {
        return Err("bad character in capture name".into());
    }
    let (stem, ext) = name.rsplit_once('.').ok_or("capture name needs an extension")?;
    let first = stem.split('.').next().unwrap_or("").to_ascii_lowercase();
    if RESERVED.contains(&first.trim_end()) {
        return Err("reserved device name".into());
    }
    if !kinds.iter().any(|k| ext.eq_ignore_ascii_case(k.ext())) {
        return Err("file type not allowed".into());
    }
    Ok(())
}

pub fn is_capture_name(name: &str) -> bool {
    check_name(name, BOTH).is_ok()
}

/// Joins a validated name onto the captures folder. The file may not exist yet; if it does it must be a
/// plain file (no symlink or junction) that resolves inside `dir`.
pub fn capture_file(dir: &Path, name: &str, kinds: &[Kind]) -> Result<PathBuf, String> {
    check_name(name, kinds)?;
    let path = dir.join(name);
    match std::fs::symlink_metadata(&path) {
        Ok(meta) => {
            if meta.file_type().is_symlink() || !meta.is_file() {
                return Err("not a plain capture file".into());
            }
            let parent = path.parent().ok_or("no parent")?;
            let a = std::fs::canonicalize(parent).map_err(|e| e.to_string())?;
            let b = std::fs::canonicalize(dir).map_err(|e| e.to_string())?;
            if a != b {
                return Err("path is outside dev-captures".into());
            }
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
        Err(e) => return Err(e.to_string()),
    }
    Ok(path)
}

/// A trash batch id is the epoch ms the batch was made: digits only, so it can never name a path.
pub fn batch_id(batch: &str) -> Result<&str, String> {
    if batch.is_empty() || batch.len() > 20 || !batch.bytes().all(|b| b.is_ascii_digit()) {
        return Err("bad batch id".into());
    }
    Ok(batch)
}

const PNG_SIGNATURE: [u8; 8] = [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];

pub fn check_png_body(body: &[u8]) -> Result<(), String> {
    if body.len() > MAX_PNG_BYTES {
        return Err("png too large".into());
    }
    if !body.starts_with(&PNG_SIGNATURE) {
        return Err("body is not a png".into());
    }
    Ok(())
}

/// Release builds and every webview but `main` are refused.
pub fn check_caller(debug_build: bool, webview_label: &str) -> Result<(), String> {
    if !debug_build {
        return Err("dev only".into());
    }
    if webview_label != "main" {
        return Err("dev captures run from the main window only".into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch(tag: &str) -> PathBuf {
        static N: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
        let n = N.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let dir = std::env::temp_dir().join(format!("rf-dev-captures-{tag}-{}-{n}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn rejects(name: &str) {
        let dir = scratch("names");
        assert!(capture_file(&dir, name, BOTH).is_err(), "should reject {name:?}");
    }

    #[test]
    fn accepts_plain_names() {
        let dir = scratch("ok");
        assert!(capture_file(&dir, "capture_home_20260101-101010.png", BOTH).is_ok());
        assert!(capture_file(&dir, "clip.MP4", BOTH).is_ok());
    }

    #[test]
    fn rejects_traversal_and_paths() {
        rejects("..\\..\\x.png");
        rejects("../x.png");
        rejects("..");
        rejects("a/b.png");
        rejects("C:\\x.png");
        rejects("C:x.png");
        rejects("\\\\server\\share\\x.png");
        rejects("x.png:stream");
    }

    #[test]
    fn rejects_bad_shapes() {
        rejects("");
        rejects(".hidden.png");
        rejects("con.png");
        rejects("CON.png");
        rejects("nul.mp4");
        rejects("com1.png");
        rejects("a\u{0}b.png");
        rejects("a\nb.png");
        rejects("a*b.png");
        rejects("trailing.png ");
        rejects("noext");
        rejects("x.exe");
        rejects("x.png.exe");
        rejects(&format!("{}.png", "a".repeat(10_000)));
        rejects(&format!("{}.png", "a".repeat(MAX_NAME_LEN)));
    }

    #[test]
    fn kind_filter_applies() {
        let dir = scratch("kinds");
        assert!(capture_file(&dir, "clip.mp4", PNG).is_err());
        assert!(capture_file(&dir, "shot.png", PNG).is_ok());
    }

    #[test]
    fn rejects_directory_named_like_a_capture() {
        let dir = scratch("dirname");
        std::fs::create_dir(dir.join("evil.png")).unwrap();
        assert!(capture_file(&dir, "evil.png", BOTH).is_err());
    }

    #[test]
    fn rejects_planted_link() {
        let dir = scratch("link");
        let outside = scratch("link-outside");
        std::fs::write(outside.join("secret.png"), b"x").unwrap();
        let link = dir.join("evil.png");
        let made = make_link(&outside.join("secret.png"), &link) || make_link(&outside, &link);
        if !made {
            eprintln!("could not create a link here; planted-link case skipped");
            return;
        }
        assert!(capture_file(&dir, "evil.png", BOTH).is_err());
    }

    #[cfg(unix)]
    fn make_link(target: &Path, link: &Path) -> bool {
        std::os::unix::fs::symlink(target, link).is_ok()
    }

    // A junction needs no privilege; a file symlink does.
    #[cfg(windows)]
    fn make_link(target: &Path, link: &Path) -> bool {
        if target.is_file() {
            return std::os::windows::fs::symlink_file(target, link).is_ok();
        }
        std::process::Command::new("cmd")
            .args(["/C", "mklink", "/J"])
            .arg(link)
            .arg(target)
            .output()
            .map(|o| o.status.success())
            .unwrap_or(false)
    }

    #[test]
    fn batch_ids_are_digits_only() {
        assert!(batch_id("1734567890123").is_ok());
        for bad in ["", "../", "..", "12/34", "12\\34", "1 2", "-1", "abc", &"9".repeat(21)] {
            assert!(batch_id(bad).is_err(), "should reject {bad:?}");
        }
    }

    #[test]
    fn png_body_checks() {
        let mut png = PNG_SIGNATURE.to_vec();
        png.extend_from_slice(&[0; 16]);
        assert!(check_png_body(&png).is_ok());
        assert!(check_png_body(b"GIF89a....").is_err());
        assert!(check_png_body(b"").is_err());
        let mut huge = PNG_SIGNATURE.to_vec();
        huge.resize(MAX_PNG_BYTES + 1, 0);
        assert!(check_png_body(&huge).is_err());
    }

    #[test]
    fn caller_gate() {
        assert!(check_caller(true, "main").is_ok());
        assert!(check_caller(false, "main").is_err());
        assert!(check_caller(true, "explorer").is_err());
        assert!(check_caller(true, "").is_err());
    }
}
