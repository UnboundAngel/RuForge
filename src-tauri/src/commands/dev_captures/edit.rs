//! Saving, copying, reverting and the marks sidecar of a capture PNG. Std only (harness-tested).

use std::fs;
use std::path::{Path, PathBuf};

use super::names::{self, capture_file, PNG};
use super::store::{self, keep_original, modified_ms, original_path};

#[cfg(test)]
use super::store::ORIGINALS_DIR;

pub const MAX_MARKS_BYTES: usize = 2 * 1024 * 1024;
const MAX_COPY_TRIES: u32 = 1000;

fn write_atomic(target: &Path, bytes: &[u8]) -> Result<(), String> {
    let mut tmp = target.as_os_str().to_owned();
    tmp.push(".tmp");
    let tmp = PathBuf::from(tmp);
    fs::write(&tmp, bytes).map_err(|e| e.to_string())?;
    fs::rename(&tmp, target).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        e.to_string()
    })
}

/// First free `<stem>_marked.png`, `<stem>_marked_2.png`, ... Never an existing name.
fn next_copy_name(dir: &Path, name: &str) -> Result<(String, PathBuf), String> {
    let stem = store::stem(name);
    for n in 1..=MAX_COPY_TRIES {
        let candidate = if n == 1 { format!("{stem}_marked.png") } else { format!("{stem}_marked_{n}.png") };
        let path = capture_file(dir, &candidate, PNG)?;
        if !path.exists() {
            return Ok((candidate, path));
        }
    }
    Err("too many copies".into())
}

/// Overwrite keeps the first original once; copy writes a new `_marked` file and touches nothing else.
/// Returns the name written and its mtime.
pub fn save_png(dir: &Path, name: &str, body: &[u8], copy: bool) -> Result<(String, u64), String> {
    names::check_png_body(body)?;
    let file = capture_file(dir, name, PNG)?;
    if !file.is_file() {
        return Err("capture not found".into());
    }
    let (written, target) = if copy {
        next_copy_name(dir, name)?
    } else {
        keep_original(dir, name, &file)?;
        (name.to_owned(), file)
    };
    write_atomic(&target, body)?;
    Ok((written, modified_ms(&target)))
}

pub fn read_marks(dir: &Path, name: &str) -> Result<Option<String>, String> {
    capture_file(dir, name, PNG)?;
    match fs::read_to_string(store::marks_path(dir, name)) {
        Ok(json) => Ok(Some(json)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

pub fn write_marks(dir: &Path, name: &str, json: &str) -> Result<(), String> {
    if !capture_file(dir, name, PNG)?.is_file() {
        return Err("capture not found".into());
    }
    if json.len() > MAX_MARKS_BYTES {
        return Err("marks too large".into());
    }
    let parsed: serde_json::Value = serde_json::from_str(json).map_err(|e| e.to_string())?;
    if parsed.get("v").and_then(serde_json::Value::as_i64) != Some(1) {
        return Err("marks need \"v\": 1".into());
    }
    let path = store::marks_path(dir, name);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    write_atomic(&path, json.as_bytes())
}

/// Puts `.originals/<name>` back over the capture, drops its sidecar and stale thumbs. Returns the new mtime.
pub fn revert(dir: &Path, name: &str) -> Result<u64, String> {
    let file = capture_file(dir, name, PNG)?;
    let original = original_path(dir, name);
    if !file.is_file() || !original.is_file() {
        return Err("no original to restore".into());
    }
    fs::rename(&original, &file).map_err(|e| e.to_string())?;
    let _ = fs::remove_file(store::marks_path(dir, name));
    store::prune_thumbs(dir, store::stem(name), "");
    Ok(modified_ms(&file))
}

#[cfg(test)]
mod tests {
    use super::*;

    const SIG: [u8; 8] = [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A];

    fn png(tail: &[u8]) -> Vec<u8> {
        let mut v = SIG.to_vec();
        v.extend_from_slice(tail);
        v
    }

    fn scratch(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("rf-dev-edit-{tag}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn overwrite_keeps_first_original_only() {
        let dir = scratch("overwrite");
        fs::write(dir.join("a.png"), png(b"v0")).unwrap();
        assert_eq!(save_png(&dir, "a.png", &png(b"v1"), false).unwrap().0, "a.png");
        save_png(&dir, "a.png", &png(b"v2"), false).unwrap();
        assert_eq!(fs::read(dir.join("a.png")).unwrap(), png(b"v2"));
        assert_eq!(fs::read(dir.join(ORIGINALS_DIR).join("a.png")).unwrap(), png(b"v0"));
        assert!(!dir.join("a.png.tmp").exists());
    }

    #[test]
    fn copy_picks_fresh_names_and_never_overwrites() {
        let dir = scratch("copy");
        fs::write(dir.join("a.png"), png(b"src")).unwrap();
        let first = save_png(&dir, "a.png", &png(b"c1"), true).unwrap().0;
        let second = save_png(&dir, "a.png", &png(b"c2"), true).unwrap().0;
        let third = save_png(&dir, "a.png", &png(b"c3"), true).unwrap().0;
        assert_eq!((first.as_str(), second.as_str(), third.as_str()), ("a_marked.png", "a_marked_2.png", "a_marked_3.png"));
        assert_eq!(fs::read(dir.join("a.png")).unwrap(), png(b"src"));
        assert_eq!(fs::read(dir.join("a_marked.png")).unwrap(), png(b"c1"));
        assert!(!dir.join(ORIGINALS_DIR).exists());
    }

    #[test]
    fn copy_name_too_long_errs() {
        let dir = scratch("copylong");
        let name = format!("{}.png", "a".repeat(names::MAX_NAME_LEN - 4));
        fs::write(dir.join(&name), png(b"x")).unwrap();
        assert!(save_png(&dir, &name, &png(b"y"), true).is_err());
    }

    #[test]
    fn save_rejects_hostile_input() {
        let dir = scratch("hostile");
        fs::write(dir.join("a.png"), png(b"keep")).unwrap();
        assert!(save_png(&dir, "a.png", b"not a png", false).is_err());
        assert!(save_png(&dir, "missing.png", &png(b"x"), false).is_err());
        for bad in ["..\\x.png", "../x.png", "C:\\x.png", "con.png", "a.mp4"] {
            assert!(save_png(&dir, bad, &png(b"x"), false).is_err());
            assert!(save_png(&dir, bad, &png(b"x"), true).is_err());
        }
        assert_eq!(fs::read(dir.join("a.png")).unwrap(), png(b"keep"));
    }

    #[test]
    fn marks_roundtrip_and_validation() {
        let dir = scratch("marks");
        fs::write(dir.join("a.png"), png(b"x")).unwrap();
        assert_eq!(read_marks(&dir, "a.png").unwrap(), None);
        write_marks(&dir, "a.png", r#"{"v":1,"marks":[]}"#).unwrap();
        assert_eq!(read_marks(&dir, "a.png").unwrap().unwrap(), r#"{"v":1,"marks":[]}"#);
        write_marks(&dir, "a.png", r#"{"v":1}"#).unwrap();

        for bad in [r#"{"marks":[]}"#, r#"{"v":2}"#, r#"{"v":"1"}"#, "[1]", "not json", ""] {
            assert!(write_marks(&dir, "a.png", bad).is_err(), "should reject {bad:?}");
        }
        let big = format!(r#"{{"v":1,"pad":"{}"}}"#, "x".repeat(3 * 1024 * 1024));
        assert!(write_marks(&dir, "a.png", &big).is_err());
        assert_eq!(read_marks(&dir, "a.png").unwrap().unwrap(), r#"{"v":1}"#);
        assert!(write_marks(&dir, "gone.png", r#"{"v":1}"#).is_err());
        for bad in ["..\\x.png", "../x.png", "C:\\x.png", "con.png", ".marks"] {
            assert!(read_marks(&dir, bad).is_err());
            assert!(write_marks(&dir, bad, r#"{"v":1}"#).is_err());
        }
    }

    #[test]
    fn revert_restores_original_and_clears_sidecar_and_thumbs() {
        let dir = scratch("revert");
        fs::write(dir.join("a.png"), png(b"v0")).unwrap();
        save_png(&dir, "a.png", &png(b"v1"), false).unwrap();
        write_marks(&dir, "a.png", r#"{"v":1}"#).unwrap();
        fs::create_dir_all(dir.join(store::THUMBS_DIR)).unwrap();
        fs::write(dir.join(store::THUMBS_DIR).join("a.123.jpg"), b"t").unwrap();
        fs::write(dir.join(store::THUMBS_DIR).join("a.b.123.jpg"), b"t").unwrap();

        revert(&dir, "a.png").unwrap();
        assert_eq!(fs::read(dir.join("a.png")).unwrap(), png(b"v0"));
        assert_eq!(read_marks(&dir, "a.png").unwrap(), None);
        assert!(!dir.join(store::THUMBS_DIR).join("a.123.jpg").exists());
        assert!(dir.join(store::THUMBS_DIR).join("a.b.123.jpg").exists());
        assert!(!original_path(&dir, "a.png").exists());
    }

    #[test]
    fn revert_without_original_errs_and_changes_nothing() {
        let dir = scratch("revert-none");
        fs::write(dir.join("a.png"), png(b"v0")).unwrap();
        assert!(revert(&dir, "a.png").is_err());
        assert!(revert(&dir, "missing.png").is_err());
        assert!(revert(&dir, "../a.png").is_err());
        assert_eq!(fs::read(dir.join("a.png")).unwrap(), png(b"v0"));
    }
}
