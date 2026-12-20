//! The terminal process writes the checked playlist here and the app process reads it back. The app
//! only takes files that sit directly in this folder and look like ours, so a hand-made
//! `--import-staged C:\Users\...\secrets.txt` reads nothing. Std only for the test harness.

use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const DIR_NAME: &str = "RuForge-import";
const PREFIX: &str = "import-";
const SUFFIX: &str = ".json";
/// Left over only when the app never started; old enough that no handoff can still be on its way.
const STALE_AFTER: Duration = Duration::from_secs(24 * 60 * 60);

pub fn staging_dir_in(temp: &Path) -> PathBuf {
    temp.join(DIR_NAME)
}

fn staging_dir() -> PathBuf {
    staging_dir_in(&std::env::temp_dir())
}

fn looks_staged(name: &str) -> bool {
    name.len() > PREFIX.len() + SUFFIX.len()
        && name.starts_with(PREFIX)
        && name.ends_with(SUFFIX)
        && name[PREFIX.len()..name.len() - SUFFIX.len()].chars().all(|c| c.is_ascii_digit() || c == '-')
}

pub fn stage_text(text: &str) -> Result<PathBuf, String> {
    stage_text_in(&staging_dir(), text)
}

pub fn stage_text_in(dir: &Path, text: &str) -> Result<PathBuf, String> {
    std::fs::create_dir_all(dir).map_err(|e| format!("couldn't make {} ({e})", dir.display()))?;
    sweep_stale(dir);
    let nanos = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    let path = dir.join(format!("{PREFIX}{}-{nanos}{SUFFIX}", std::process::id()));
    std::fs::write(&path, text).map_err(|e| format!("couldn't write {} ({e})", path.display()))?;
    Ok(path)
}

pub fn remove_staged(path: &Path) {
    let _ = std::fs::remove_file(path);
}

fn sweep_stale(dir: &Path) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        let old = entry
            .metadata()
            .and_then(|m| m.modified())
            .ok()
            .and_then(|t| t.elapsed().ok())
            .is_some_and(|age| age > STALE_AFTER);
        if old && looks_staged(&entry.file_name().to_string_lossy()) {
            let _ = std::fs::remove_file(entry.path());
        }
    }
}

/// Reads and deletes a staged playlist, or refuses anything that isn't one of ours.
pub fn take_staged(path: &Path) -> Result<String, String> {
    take_staged_in(&staging_dir(), path)
}

pub fn take_staged_in(dir: &Path, path: &Path) -> Result<String, String> {
    let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    if !looks_staged(&name) {
        return Err("not a staged import".into());
    }
    let dir = std::fs::canonicalize(dir).map_err(|_| "no staging folder".to_string())?;
    let file = std::fs::canonicalize(path).map_err(|_| "staged import is gone".to_string())?;
    if file.parent() != Some(dir.as_path()) || !std::fs::metadata(&file).map(|m| m.is_file()).unwrap_or(false) {
        return Err("not a staged import".into());
    }
    let len = std::fs::metadata(&file).map(|m| m.len()).unwrap_or(u64::MAX);
    if len > super::args::MAX_IMPORT_BYTES {
        remove_staged(&file);
        return Err("staged import too big".into());
    }
    let text = std::fs::read_to_string(&file).map_err(|e| e.to_string());
    remove_staged(&file);
    text
}
