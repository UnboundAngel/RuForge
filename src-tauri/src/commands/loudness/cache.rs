//! On-disk loudness cache. A file's key is its size, mtime and a hash of its first and last 64 KB,
//! so moving or renaming a library keeps every measurement. `.json` is a profile, `.none` is no audio.

use super::{path_digest, LoudnessProfile, Measured, PROFILE_VERSION};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

const SAMPLE: u64 = 64 * 1024;
const INDEX_FILE: &str = "stems.json";
const STEM_LEN: usize = 24;
/// A cache file is only pruned once it is this old, so a library on a drive that is unplugged for a
/// while keeps its measurements.
const PRUNE_MIN_AGE: Duration = Duration::from_secs(30 * 24 * 3600);
const PRUNE_BATCH: usize = 500;

pub(crate) enum Cached {
    Profile(LoudnessProfile),
    /// Measured before and found no audio stream, so a library pass does not retry it forever.
    NoAudio,
    Miss,
}

#[derive(Clone, Serialize, Deserialize)]
struct IndexEntry {
    size: u64,
    mtime: u64,
    stem: String,
}

/// Remembers each file's stem by path, size and mtime so the content hash is read once, not on every pass.
#[derive(Default)]
struct Index {
    loaded: bool,
    dirty: bool,
    entries: HashMap<String, IndexEntry>,
}

fn index() -> std::sync::MutexGuard<'static, Index> {
    static I: OnceLock<Mutex<Index>> = OnceLock::new();
    I.get_or_init(Mutex::default).lock().unwrap_or_else(|e| e.into_inner())
}

pub(crate) fn cache_dir(app: &AppHandle) -> Option<PathBuf> {
    let dir = app.path().app_cache_dir().ok()?.join("loudness");
    std::fs::create_dir_all(&dir).ok()?;
    Some(dir)
}

fn hex12(digest: &[u8]) -> String {
    digest.iter().take(12).map(|b| format!("{b:02x}")).collect()
}

fn content_stem(media: &Path, size: u64, mtime: u64) -> Option<String> {
    let mut file = std::fs::File::open(media).ok()?;
    let mut h = Sha256::new();
    h.update(b"content1");
    h.update(size.to_le_bytes());
    h.update(mtime.to_le_bytes());
    let mut head = vec![0u8; SAMPLE.min(size) as usize];
    file.read_exact(&mut head).ok()?;
    h.update(&head);
    if size > SAMPLE {
        let tail_len = SAMPLE.min(size - SAMPLE);
        file.seek(SeekFrom::Start(size - tail_len)).ok()?;
        let mut tail = vec![0u8; tail_len as usize];
        file.read_exact(&mut tail).ok()?;
        h.update(&tail);
    }
    Some(hex12(&h.finalize()))
}

/// The pre-content key: path, size and mtime.
fn legacy_stem(media: &Path, size: u64, mtime: u64) -> String {
    let mut tail = size.to_le_bytes().to_vec();
    tail.extend_from_slice(&mtime.to_le_bytes());
    hex12(&path_digest(&media.to_string_lossy(), &tail))
}

fn adopt_legacy(dir: &Path, media: &Path, size: u64, mtime: u64, stem: &Path) {
    let legacy = dir.join(legacy_stem(media, size, mtime));
    if legacy == stem {
        return;
    }
    for ext in ["json", "none"] {
        let (from, to) = (legacy.with_extension(ext), stem.with_extension(ext));
        if from.is_file() && !to.exists() {
            let _ = std::fs::rename(from, to);
        }
    }
}

fn ensure_loaded(idx: &mut Index, dir: &Path) {
    if idx.loaded {
        return;
    }
    idx.loaded = true;
    if let Ok(bytes) = std::fs::read(dir.join(INDEX_FILE)) {
        if let Ok(entries) = serde_json::from_slice(&bytes) {
            idx.entries = entries;
        }
    }
}

/// Cache path without the `.json` / `.none` extension. `None` when the file cannot be read.
pub(crate) fn cache_stem(dir: &Path, media: &Path) -> Option<PathBuf> {
    let meta = std::fs::metadata(media).ok()?;
    let size = meta.len();
    let mtime = meta.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_secs();
    let key = if cfg!(windows) { media.to_string_lossy().to_lowercase() } else { media.to_string_lossy().into_owned() };
    {
        let mut idx = index();
        ensure_loaded(&mut idx, dir);
        if let Some(e) = idx.entries.get(&key) {
            if e.size == size && e.mtime == mtime {
                return Some(dir.join(&e.stem));
            }
        }
    }
    let stem = dir.join(content_stem(media, size, mtime)?);
    adopt_legacy(dir, media, size, mtime, &stem);
    let name = stem.file_name()?.to_string_lossy().into_owned();
    let mut idx = index();
    idx.entries.insert(key, IndexEntry { size, mtime, stem: name });
    idx.dirty = true;
    Some(stem)
}

pub(crate) fn flush_index(dir: &Path) {
    let bytes = {
        let mut idx = index();
        if !idx.dirty {
            return;
        }
        idx.dirty = false;
        serde_json::to_vec(&idx.entries)
    };
    if let Ok(bytes) = bytes {
        let _ = crate::library::snapshot_cache::write_atomic(&dir.join(INDEX_FILE), &bytes);
    }
}

pub(crate) fn lookup(stem: Option<&Path>) -> Cached {
    let Some(stem) = stem else { return Cached::Miss };
    if let Ok(bytes) = std::fs::read(stem.with_extension("json")) {
        if let Ok(p) = serde_json::from_slice::<LoudnessProfile>(&bytes) {
            if p.v == PROFILE_VERSION {
                return Cached::Profile(p);
            }
        }
    }
    if stem.with_extension("none").is_file() {
        return Cached::NoAudio;
    }
    Cached::Miss
}

pub(crate) fn is_cached(stem: Option<&Path>) -> bool {
    !matches!(lookup(stem), Cached::Miss)
}

pub(crate) fn store(stem: Option<&Path>, m: &Measured) {
    let Some(stem) = stem else { return };
    let write = |ext: &str, bytes: &[u8]| {
        let _ = crate::library::snapshot_cache::write_atomic(&stem.with_extension(ext), bytes);
    };
    match m {
        Measured::Profile(p) => {
            if let Ok(bytes) = serde_json::to_vec(p) {
                write("json", &bytes);
            }
        }
        Measured::NoAudio => write("none", b""),
        Measured::Unreadable => {}
    }
}

fn is_stem_name(name: &str) -> bool {
    name.len() == STEM_LEN && name.bytes().all(|b| b.is_ascii_hexdigit())
}

/// Deletes cache files that belong to no library entry, at most `PRUNE_BATCH` per call.
/// Refuses an empty library: that is a failed walk or an unplugged drive, not a real library.
pub(crate) fn prune(dir: &Path, library: &[String]) -> usize {
    if library.is_empty() {
        return 0;
    }
    let mut keep: HashSet<String> = HashSet::with_capacity(library.len());
    for p in library {
        if let Some(name) = cache_stem(dir, Path::new(p)).and_then(|s| s.file_name().map(|n| n.to_string_lossy().into_owned())) {
            keep.insert(name);
        }
    }
    {
        let live: HashSet<String> = library.iter().map(|p| p.to_lowercase()).collect();
        let mut idx = index();
        let before = idx.entries.len();
        idx.entries.retain(|k, _| live.contains(k));
        if idx.entries.len() != before {
            idx.dirty = true;
        }
    }
    let _ = std::fs::remove_file(dir.join("known.json"));
    let Ok(read) = std::fs::read_dir(dir) else { return 0 };
    let now = SystemTime::now();
    let mut removed = 0;
    for entry in read.flatten() {
        if removed >= PRUNE_BATCH {
            break;
        }
        let path = entry.path();
        let ext_ok = matches!(path.extension().and_then(|e| e.to_str()), Some("json" | "none"));
        let Some(stem) = path.file_stem().and_then(|s| s.to_str()) else { continue };
        if !ext_ok || !is_stem_name(stem) || keep.contains(stem) {
            continue;
        }
        let old = entry
            .metadata()
            .and_then(|m| m.modified())
            .ok()
            .and_then(|m| now.duration_since(m).ok())
            .is_some_and(|age| age >= PRUNE_MIN_AGE);
        if old && std::fs::remove_file(&path).is_ok() {
            removed += 1;
        }
    }
    flush_index(dir);
    removed
}
