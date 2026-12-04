//! Background loudness measuring, so a file is levelled from its first second instead of a few
//! seconds in. New library files (downloads, files dropped into a library folder) are measured on
//! their own; the existing library only when the user asks. One idle-priority ffmpeg at a time.

use super::{cache_dir, cache_stem, is_cached, measure_cached, Measured};
use crate::commands::gallery::GalleryEntry;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::collections::{HashSet, VecDeque};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

/// Empty ping; the UI pulls numbers through `loudness_library_status`.
pub const PROGRESS_EVENT: &str = "loudness-progress";
const KNOWN_FILE: &str = "known.json";
const SPEED_FILE: &str = "speed.json";
/// Weight of the newest file in the running average; file lengths vary a lot, so keep it gentle.
const SPEED_WEIGHT: f32 = 0.15;
/// Gives a slow disk a breather between files; the decode itself already runs at idle priority.
const PAUSE_BETWEEN_FILES: Duration = Duration::from_millis(150);

static AUTO: AtomicBool = AtomicBool::new(true);

#[derive(Default)]
struct State {
    library: Vec<String>,
    library_gen: u64,
    /// Path keys from the previous walk; `None` until read from disk.
    known: Option<Option<HashSet<u64>>>,
    pending: VecDeque<String>,
    queued: HashSet<String>,
    running: bool,
    cancel: bool,
    /// Library files with a cached result. Counted lazily, then kept current by the worker.
    measured: Option<u32>,
    batch_done: u32,
    batch_total: u32,
    /// Running average of background seconds per file on this machine; `None` until read from disk.
    sec_per_file: Option<Option<f32>>,
}

fn state() -> &'static Mutex<State> {
    static S: OnceLock<Mutex<State>> = OnceLock::new();
    S.get_or_init(Mutex::default)
}

fn lock() -> std::sync::MutexGuard<'static, State> {
    state().lock().unwrap_or_else(|e| e.into_inner())
}

/// Stable across builds (unlike `DefaultHasher`), since the known set is persisted.
fn path_key(path: &str) -> u64 {
    let digest = Sha256::digest(path.to_lowercase().as_bytes());
    u64::from_le_bytes(digest[..8].try_into().expect("8 bytes"))
}

fn library_paths(entries: &[GalleryEntry]) -> Vec<String> {
    let mut out = Vec::new();
    for entry in entries {
        match entry {
            GalleryEntry::Media { file } => out.push(file.path.clone()),
            GalleryEntry::Playlist { playlist } => out.extend(playlist.items.iter().map(|i| i.path.clone())),
        }
    }
    out
}

fn load_known(dir: &Path) -> Option<HashSet<u64>> {
    let bytes = std::fs::read(dir.join(KNOWN_FILE)).ok()?;
    serde_json::from_slice::<Vec<u64>>(&bytes).ok().map(|v| v.into_iter().collect())
}

fn save_known(dir: &Path, keys: &HashSet<u64>) {
    if let Ok(bytes) = serde_json::to_vec(&keys.iter().collect::<Vec<_>>()) {
        let _ = crate::library::snapshot_cache::write_atomic(&dir.join(KNOWN_FILE), &bytes);
    }
}

fn load_speed(dir: &Path) -> Option<f32> {
    let bytes = std::fs::read(dir.join(SPEED_FILE)).ok()?;
    serde_json::from_slice::<f32>(&bytes).ok().filter(|v| v.is_finite() && *v > 0.0)
}

fn note_speed(dir: &Path, secs: f32) {
    let avg = {
        let mut st = lock();
        let slot = st.sec_per_file.get_or_insert_with(|| load_speed(dir));
        let avg = match *slot {
            Some(prev) => prev + (secs - prev) * SPEED_WEIGHT,
            None => secs,
        };
        *slot = Some(avg);
        avg
    };
    if let Ok(bytes) = serde_json::to_vec(&avg) {
        let _ = crate::library::snapshot_cache::write_atomic(&dir.join(SPEED_FILE), &bytes);
    }
}

fn uncached(dir: &Path, paths: Vec<String>) -> Vec<String> {
    paths
        .into_iter()
        .filter(|p| !is_cached(cache_stem(dir, Path::new(p)).as_deref()))
        .collect()
}

/// Called after every full library walk. Files that were not in the previous walk are queued.
/// The first walk ever only records the library: measuring an existing library is the user's call.
pub fn note_library_walk(app: &AppHandle, entries: &[GalleryEntry]) {
    let paths = library_paths(entries);
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let Some(dir) = cache_dir(&app) else { return };
        let current: HashSet<u64> = paths.iter().map(|p| path_key(p)).collect();
        let fresh: Vec<String> = {
            let mut st = lock();
            st.library = paths.clone();
            st.library_gen += 1;
            st.measured = None;
            let known = st.known.get_or_insert_with(|| load_known(&dir));
            let fresh = match known {
                Some(prev) => paths.into_iter().filter(|p| !prev.contains(&path_key(p))).collect(),
                None => Vec::new(),
            };
            if known.as_ref() != Some(&current) {
                save_known(&dir, &current);
                *known = Some(current);
            }
            fresh
        };
        if AUTO.load(Ordering::Relaxed) && !fresh.is_empty() {
            let todo = uncached(&dir, fresh);
            enqueue(&app, todo);
        }
        let _ = app.emit(PROGRESS_EVENT, ());
    });
}

fn enqueue(app: &AppHandle, paths: Vec<String>) {
    let start = {
        let mut st = lock();
        for p in paths {
            if st.queued.insert(p.to_lowercase()) {
                st.pending.push_back(p);
                st.batch_total += 1;
            }
        }
        let start = !st.running && !st.pending.is_empty();
        if start {
            st.running = true;
            st.cancel = false;
        }
        start
    };
    if start {
        let app = app.clone();
        tauri::async_runtime::spawn(async move { worker(app).await });
    }
}

fn finish_batch(st: &mut State) {
    st.pending.clear();
    st.queued.clear();
    st.running = false;
    st.cancel = false;
    st.batch_done = 0;
    st.batch_total = 0;
}

async fn worker(app: AppHandle) {
    let dir = cache_dir(&app);
    loop {
        let next = {
            let mut st = lock();
            let next = if st.cancel { None } else { st.pending.pop_front() };
            if next.is_none() {
                finish_batch(&mut st);
            }
            next
        };
        let Some(path) = next else {
            let _ = app.emit(PROGRESS_EVENT, ());
            return;
        };
        let stem = dir.as_deref().and_then(|d| cache_stem(d, Path::new(&path)));
        let was_cached = is_cached(stem.as_deref());
        let started = Instant::now();
        let result = if was_cached { None } else { Some(measure_cached(&app, &path, true).await) };
        if let (Some(Ok(Measured::Profile(_))), Some(d)) = (&result, dir.as_deref()) {
            note_speed(d, started.elapsed().as_secs_f32());
        }
        {
            let mut st = lock();
            st.queued.remove(&path.to_lowercase());
            st.batch_done += 1;
            if matches!(result, Some(Ok(Measured::Profile(_) | Measured::NoAudio))) {
                if let Some(m) = st.measured.as_mut() {
                    *m += 1;
                }
            }
        }
        let _ = app.emit(PROGRESS_EVENT, ());
        if !was_cached {
            tokio::time::sleep(PAUSE_BETWEEN_FILES).await;
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoudnessLibraryStatus {
    pub total: u32,
    pub measured: u32,
    pub running: bool,
    pub batch_done: u32,
    pub batch_total: u32,
    /// Seconds one file takes in the background here, from earlier runs.
    pub sec_per_file: Option<f32>,
}

fn snapshot(st: &State) -> LoudnessLibraryStatus {
    let total = st.library.len() as u32;
    LoudnessLibraryStatus {
        total,
        measured: st.measured.unwrap_or(0).min(total),
        running: st.running,
        batch_done: st.batch_done,
        batch_total: st.batch_total,
        sec_per_file: st.sec_per_file.flatten(),
    }
}

async fn counted_status(app: &AppHandle) -> LoudnessLibraryStatus {
    let (library, gen, need_count) = {
        let st = lock();
        (st.library.clone(), st.library_gen, st.measured.is_none())
    };
    let dir = cache_dir(app);
    if let Some(d) = dir.as_deref() {
        let mut st = lock();
        if st.sec_per_file.is_none() {
            st.sec_per_file = Some(load_speed(d));
        }
    }
    if need_count {
        if let Some(dir) = dir {
            let n = tauri::async_runtime::spawn_blocking(move || {
                let todo = library.len();
                todo - uncached(&dir, library).len()
            })
            .await
            .unwrap_or(0) as u32;
            let mut st = lock();
            if st.library_gen == gen && st.measured.is_none() {
                st.measured = Some(n);
            }
        }
    }
    snapshot(&lock())
}

#[tauri::command]
pub async fn loudness_library_status(app: AppHandle) -> Result<LoudnessLibraryStatus, String> {
    Ok(counted_status(&app).await)
}

/// Queues every library file without a cached result.
#[tauri::command]
pub async fn loudness_measure_library(app: AppHandle) -> Result<LoudnessLibraryStatus, String> {
    let dir: PathBuf = cache_dir(&app).ok_or("no cache directory")?;
    let library = lock().library.clone();
    let todo = tauri::async_runtime::spawn_blocking(move || uncached(&dir, library))
        .await
        .map_err(|e| e.to_string())?;
    enqueue(&app, todo);
    Ok(counted_status(&app).await)
}

/// Stops after the file being measured now; what was measured stays cached.
#[tauri::command]
pub fn loudness_stop() {
    let mut st = lock();
    if st.running {
        st.cancel = true;
    }
}

/// Mirrors Settings > Playback > Volume leveling being on, so new files are not measured while it is off.
#[tauri::command]
pub fn loudness_set_auto(enabled: bool) {
    AUTO.store(enabled, Ordering::Relaxed);
}
