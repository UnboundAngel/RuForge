//! On-disk copy of the last published desktop projection. Loaded at startup so
//! the library shows immediately while the real walk runs in the background.

use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};

use crate::commands::gallery::GalleryEntry;

const SNAPSHOT_FILE: &str = "library-desktop-snapshot.json";
const SNAPSHOT_VERSION: u32 = 1;

#[derive(Deserialize)]
struct SnapshotFile {
    v: u32,
    roots: Vec<String>,
    version: String,
    entries: Vec<GalleryEntry>,
}

#[derive(Serialize)]
struct SnapshotFileRef<'a> {
    v: u32,
    roots: &'a [String],
    version: &'a str,
    entries: &'a [GalleryEntry],
}

pub(crate) struct LoadedSnapshot {
    pub version: String,
    pub entries: Vec<GalleryEntry>,
}

/// Temp file then rename, so a crash mid-write never leaves a half-written cache.
pub(crate) fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    static WRITE_LOCK: Mutex<()> = Mutex::new(());
    let _guard = WRITE_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, bytes).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, path).map_err(|e| e.to_string())
}

/// None when the file is missing, corrupt, from another format version, or was
/// written for different roots.
pub(crate) fn load(cache_dir: &Path, roots: &[String]) -> Option<LoadedSnapshot> {
    let data = std::fs::read(cache_dir.join(SNAPSHOT_FILE)).ok()?;
    let file: SnapshotFile = match serde_json::from_slice(&data) {
        Ok(f) => f,
        Err(e) => {
            crate::rf_log!("library.cache", log::Level::Debug, "desktop snapshot ignored: {e}");
            return None;
        }
    };
    if file.v != SNAPSHOT_VERSION || file.roots != roots {
        crate::rf_log!("library.cache", log::Level::Debug, "desktop snapshot ignored: version or roots differ");
        return None;
    }
    Some(LoadedSnapshot { version: file.version, entries: file.entries })
}

/// Fire and forget on the blocking pool.
pub(crate) fn save_detached(
    cache_dir: PathBuf,
    roots: Vec<String>,
    version: String,
    entries: Vec<GalleryEntry>,
) {
    drop(tokio::task::spawn_blocking(move || {
        let bytes = match serde_json::to_vec(&SnapshotFileRef {
            v: SNAPSHOT_VERSION,
            roots: &roots,
            version: &version,
            entries: &entries,
        }) {
            Ok(b) => b,
            Err(e) => {
                crate::rf_log!("library.cache", log::Level::Warn, "desktop snapshot encode failed: {e}");
                return;
            }
        };
        if let Err(e) = write_atomic(&cache_dir.join(SNAPSHOT_FILE), &bytes) {
            crate::rf_log!("library.cache", log::Level::Warn, "desktop snapshot save failed: {e}");
        }
    }));
}
