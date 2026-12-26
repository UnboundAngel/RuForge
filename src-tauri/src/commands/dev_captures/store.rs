//! Files under the captures folder: trash batches, restore, originals. Std only (harness-tested).

use std::fs;
use std::path::{Path, PathBuf};

use super::names::{self, BOTH};

pub const TRASH_DIR: &str = ".trash";
pub const ORIGINALS_DIR: &str = ".originals";
pub const THUMBS_DIR: &str = ".thumbs";
pub const MARKS_DIR: &str = ".marks";

pub fn stem(name: &str) -> &str {
    name.rsplit_once('.').map_or(name, |(s, _)| s)
}

pub fn original_path(dir: &Path, name: &str) -> PathBuf {
    dir.join(ORIGINALS_DIR).join(name)
}

pub fn marks_path(dir: &Path, name: &str) -> PathBuf {
    dir.join(MARKS_DIR).join(format!("{name}.json"))
}

/// Drops thumbs of `stem` except `keep`. The part after `<stem>.` must be digits so `a.b` never eats `a`'s.
pub fn prune_thumbs(dir: &Path, stem: &str, keep: &str) {
    let thumbs = dir.join(THUMBS_DIR);
    let Ok(read) = fs::read_dir(&thumbs) else { return };
    let prefix = format!("{stem}.");
    for entry in read.flatten() {
        let file = entry.file_name();
        let Some(file) = file.to_str() else { continue };
        let Some(mid) = file.strip_prefix(&prefix).and_then(|r| r.strip_suffix(".jpg")) else {
            continue;
        };
        if file != keep && !mid.is_empty() && mid.bytes().all(|b| b.is_ascii_digit()) {
            let _ = fs::remove_file(entry.path());
        }
    }
}

pub fn modified_ms(path: &Path) -> u64 {
    fs::metadata(path)
        .ok()
        .and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn move_file(from: &Path, to_dir: &Path, name: &str) -> Result<(), String> {
    fs::create_dir_all(to_dir).map_err(|e| e.to_string())?;
    fs::rename(from, to_dir.join(name)).map_err(|e| e.to_string())
}

/// Moves the saved original and marks sidecar of `name` from one capture root to another.
fn move_companions(from: &Path, to: &Path, name: &str) -> Result<(), String> {
    for (sub, file) in [(ORIGINALS_DIR, name.to_owned()), (MARKS_DIR, format!("{name}.json"))] {
        let src = from.join(sub).join(&file);
        if src.is_file() {
            move_file(&src, &to.join(sub), &file)?;
        }
    }
    Ok(())
}

/// Moves each capture (plus its original and marks) into `.trash/<batch>/`. Missing names are skipped.
pub fn trash(dir: &Path, wanted: &[String], batch: &str) -> Result<usize, String> {
    let batch = names::batch_id(batch)?;
    let mut files: Vec<(&str, PathBuf)> = Vec::new();
    for name in wanted {
        files.push((name.as_str(), names::capture_file(dir, name, BOTH)?));
    }
    let dest = dir.join(TRASH_DIR).join(batch);
    let mut moved = 0;
    for (name, file) in files {
        if !file.is_file() {
            continue;
        }
        move_file(&file, &dest, name)?;
        move_companions(dir, &dest, name)?;
        prune_thumbs(dir, stem(name), "");
        moved += 1;
    }
    Ok(moved)
}

/// Puts a batch back. Returns the names that could not come back because the name is taken again.
pub fn restore(dir: &Path, batch: &str) -> Result<Vec<String>, String> {
    let src = dir.join(TRASH_DIR).join(names::batch_id(batch)?);
    let mut taken = Vec::new();
    let Ok(read) = fs::read_dir(&src) else {
        return Ok(taken);
    };
    for entry in read.flatten() {
        let Some(name) = entry.file_name().to_str().map(str::to_owned) else {
            continue;
        };
        // The `.originals` folder inside the batch fails the name check, so only captures pass.
        let Ok(target) = names::capture_file(dir, &name, BOTH) else {
            continue;
        };
        if target.exists() {
            taken.push(name);
            continue;
        }
        fs::rename(entry.path(), &target).map_err(|e| e.to_string())?;
        move_companions(&src, dir, &name)?;
    }
    let _ = fs::remove_dir(src.join(ORIGINALS_DIR));
    let _ = fs::remove_dir(src.join(MARKS_DIR));
    let _ = fs::remove_dir(&src);
    Ok(taken)
}

/// Batch folders older than `max_age_ms`; the caller sends them to the OS recycle bin.
pub fn old_batches(dir: &Path, now_ms: u64, max_age_ms: u64) -> Vec<PathBuf> {
    let Ok(read) = fs::read_dir(dir.join(TRASH_DIR)) else {
        return Vec::new();
    };
    read.flatten()
        .filter(|e| {
            e.file_name()
                .to_str()
                .and_then(|n| names::batch_id(n).ok())
                .and_then(|n| n.parse::<u64>().ok())
                .is_some_and(|made| now_ms.saturating_sub(made) > max_age_ms)
        })
        .map(|e| e.path())
        .collect()
}

const AGENT_PREFIX: &str = "agent_";

/// Names of agent captures to trash: past the newest `keep`, or older than `max_age_ms`.
/// Anything without the `agent_` prefix is never listed, so user shots are never auto-trashed.
pub fn agent_prune(items: &[(&str, u64)], now_ms: u64, keep: usize, max_age_ms: u64) -> Vec<String> {
    let mut agent: Vec<&(&str, u64)> = items.iter().filter(|(n, _)| n.starts_with(AGENT_PREFIX)).collect();
    agent.sort_by(|a, b| b.1.cmp(&a.1));
    agent
        .iter()
        .enumerate()
        .filter(|(i, (_, made))| *i >= keep || now_ms.saturating_sub(*made) > max_age_ms)
        .map(|(_, (n, _))| (*n).to_owned())
        .collect()
}

/// Copies the current file to `.originals/<name>` the first time it is overwritten.
pub fn keep_original(dir: &Path, name: &str, file: &Path) -> Result<(), String> {
    let kept = original_path(dir, name);
    if kept.exists() {
        return Ok(());
    }
    fs::create_dir_all(dir.join(ORIGINALS_DIR)).map_err(|e| e.to_string())?;
    fs::copy(file, kept).map(|_| ()).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("rf-dev-store-{tag}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn trash_then_restore_brings_back_file_and_original() {
        let dir = scratch("roundtrip");
        fs::write(dir.join("a.png"), b"edited").unwrap();
        fs::create_dir(dir.join(ORIGINALS_DIR)).unwrap();
        fs::write(dir.join(ORIGINALS_DIR).join("a.png"), b"orig").unwrap();

        assert_eq!(trash(&dir, &["a.png".into(), "gone.png".into()], "1000").unwrap(), 1);
        assert!(!dir.join("a.png").exists());
        assert!(!dir.join(ORIGINALS_DIR).join("a.png").exists());

        assert!(restore(&dir, "1000").unwrap().is_empty());
        assert_eq!(fs::read(dir.join("a.png")).unwrap(), b"edited");
        assert_eq!(fs::read(dir.join(ORIGINALS_DIR).join("a.png")).unwrap(), b"orig");
        assert!(!dir.join(TRASH_DIR).join("1000").exists());
    }

    #[test]
    fn trash_and_restore_carry_marks_and_drop_thumbs() {
        let dir = scratch("marks");
        fs::write(dir.join("a.png"), b"x").unwrap();
        fs::create_dir_all(dir.join(MARKS_DIR)).unwrap();
        fs::write(marks_path(&dir, "a.png"), b"{\"v\":1}").unwrap();
        fs::create_dir_all(dir.join(THUMBS_DIR)).unwrap();
        fs::write(dir.join(THUMBS_DIR).join("a.5.jpg"), b"t").unwrap();

        trash(&dir, &["a.png".into()], "1000").unwrap();
        assert!(!marks_path(&dir, "a.png").exists());
        assert!(!dir.join(THUMBS_DIR).join("a.5.jpg").exists());
        assert!(dir.join(TRASH_DIR).join("1000").join(MARKS_DIR).join("a.png.json").exists());

        restore(&dir, "1000").unwrap();
        assert_eq!(fs::read(marks_path(&dir, "a.png")).unwrap(), b"{\"v\":1}");
        assert!(!dir.join(TRASH_DIR).join("1000").exists());
    }

    #[test]
    fn restore_reports_taken_names_and_keeps_them_in_trash() {
        let dir = scratch("taken");
        fs::write(dir.join("a.png"), b"old").unwrap();
        trash(&dir, &["a.png".into()], "1000").unwrap();
        fs::write(dir.join("a.png"), b"new").unwrap();
        assert_eq!(restore(&dir, "1000").unwrap(), vec!["a.png".to_string()]);
        assert_eq!(fs::read(dir.join("a.png")).unwrap(), b"new");
        assert!(dir.join(TRASH_DIR).join("1000").join("a.png").exists());
    }

    #[test]
    fn hostile_input_touches_nothing() {
        let dir = scratch("hostile");
        let outside = scratch("hostile-outside");
        fs::write(outside.join("x.png"), b"keep").unwrap();
        fs::write(dir.join("a.png"), b"keep").unwrap();
        for bad in ["..\\x.png", "../x.png", "C:\\x.png", "con.png"] {
            assert!(trash(&dir, &["a.png".into(), bad.into()], "1000").is_err());
        }
        // Names are checked before anything moves, so the good one stayed put.
        assert!(dir.join("a.png").exists());
        assert!(outside.join("x.png").exists());
        for bad in ["", "../", "..", "1/2", "abc"] {
            assert!(trash(&dir, &["a.png".into()], bad).is_err());
            assert!(restore(&dir, bad).is_err());
        }
    }

    #[test]
    fn old_batches_picks_only_aged_digit_folders() {
        let dir = scratch("old");
        for name in ["1000", "9000", "notes"] {
            fs::create_dir_all(dir.join(TRASH_DIR).join(name)).unwrap();
        }
        let got = old_batches(&dir, 10_000, 5_000);
        assert_eq!(got, vec![dir.join(TRASH_DIR).join("1000")]);
    }

    #[test]
    fn agent_prune_keeps_newest_and_recent_and_spares_user_shots() {
        let h = 3_600_000;
        let now = 1000 * h;
        let items = [
            ("agent_a.png", now - h),
            ("agent_b.png", now - 2 * h),
            ("agent_c.png", now - 3 * h),
            ("agent_old.mp4", now - 60 * h),
            ("shot_ancient.png", 1),
            ("capture_x.png", now - 500 * h),
        ];
        assert_eq!(agent_prune(&items, now, 24, 48 * h), vec!["agent_old.mp4".to_string()]);
        assert_eq!(agent_prune(&items, now, 2, 48 * h), vec!["agent_c.png", "agent_old.mp4"]);
        assert!(agent_prune(&[], now, 2, 48 * h).is_empty());
    }

    #[test]
    fn keep_original_copies_once() {
        let dir = scratch("orig");
        let file = dir.join("a.png");
        fs::write(&file, b"first").unwrap();
        keep_original(&dir, "a.png", &file).unwrap();
        fs::write(&file, b"second").unwrap();
        keep_original(&dir, "a.png", &file).unwrap();
        assert_eq!(fs::read(dir.join(ORIGINALS_DIR).join("a.png")).unwrap(), b"first");
    }
}
