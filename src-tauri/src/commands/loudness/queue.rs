//! Background loudness measuring, so a file is levelled from its first second instead of a few
//! seconds in. While volume leveling is on, every library file without a cached result is measured:
//! after each library walk (startup, download finish, settings changes), when leveling is switched
//! on, and when the download tools finish installing. A file copied into a library folder is only
//! seen by the next walk, there is no folder watcher. One idle-priority ffmpeg at a time.

use super::cache::{cache_dir, cache_stem, flush_index, is_cached, prune};
use super::{flight, measure_cached, path_digest, Lane, Measured};
use crate::commands::gallery::{is_ytdlp_stream_intermediate_stem, GalleryEntry};
use serde::Serialize;
use std::collections::{HashSet, VecDeque};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

/// Empty ping; the UI pulls numbers through `loudness_library_status`.
pub const PROGRESS_EVENT: &str = "loudness-progress";
const SPEED_FILE: &str = "speed.json";
/// Weight of the newest file in the running average; file lengths vary a lot, so keep it gentle.
const SPEED_WEIGHT: f32 = 0.15;
/// Gives a slow disk a breather between files; the decode itself already runs at idle priority.
const PAUSE_BETWEEN_FILES: Duration = Duration::from_millis(150);
const PRUNE_EVERY: Duration = Duration::from_secs(6 * 3600);

/// Off until the frontend reports the Volume leveling setting, so the startup walk queues nothing
/// while leveling is off; switching it on queues the backlog.
static AUTO: AtomicBool = AtomicBool::new(false);

#[derive(Default)]
struct State {
    library: Arc<Vec<String>>,
    library_gen: u64,
    pending: VecDeque<String>,
    /// Path keys that are pending or being measured.
    queued: HashSet<u64>,
    /// Path keys ffmpeg could not read this session; not retried until leveling is toggled or measured by hand.
    failed: HashSet<u64>,
    running: bool,
    cancel: bool,
    /// Library path keys at the moment the user pressed Stop. Later walks leave them alone, so Stop
    /// sticks, while files added afterwards (new downloads) are still measured. Cleared by an
    /// explicit Measure or by switching leveling back on.
    stopped: Option<HashSet<u64>>,
    /// Library files with a cached result. Counted lazily, then kept current by the worker.
    measured: Option<u32>,
    batch_done: u32,
    batch_total: u32,
    /// Running average of background seconds per file on this machine; `None` until read from disk.
    sec_per_file: Option<Option<f32>>,
    last_prune: Option<Instant>,
}

fn state() -> &'static Mutex<State> {
    static S: OnceLock<Mutex<State>> = OnceLock::new();
    S.get_or_init(Mutex::default)
}

fn lock() -> std::sync::MutexGuard<'static, State> {
    state().lock().unwrap_or_else(|e| e.into_inner())
}

fn path_key(path: &str) -> u64 {
    u64::from_le_bytes(path_digest(path, &[])[..8].try_into().expect("8 bytes"))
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

fn uncached(dir: &Path, paths: &[String]) -> Vec<String> {
    paths
        .iter()
        .filter(|p| !is_cached(cache_stem(dir, Path::new(p)).as_deref()))
        .cloned()
        .collect()
}

/// yt-dlp format fragments and merge temps are not finished files; they get a profile when the final file lands.
fn is_finished_file(path: &str) -> bool {
    match Path::new(path).file_stem().and_then(|s| s.to_str()) {
        Some(stem) => !is_ytdlp_stream_intermediate_stem(stem),
        None => true,
    }
}

/// Called after every full library walk with the entries that still exist.
pub fn note_library_walk(app: &AppHandle, entries: &[GalleryEntry]) {
    let paths = library_paths(entries);
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        {
            let mut st = lock();
            st.library = Arc::new(paths);
            st.library_gen += 1;
            st.measured = None;
        }
        queue_uncached(&app);
        let _ = app.emit(PROGRESS_EVENT, ());
    });
}

/// Queues every library file without a cached result, if leveling is on. Blocking (stats and hashes files).
fn queue_uncached(app: &AppHandle) {
    if !AUTO.load(Ordering::Relaxed) {
        return;
    }
    let Some(dir) = cache_dir(app) else { return };
    let (library, stopped) = {
        let st = lock();
        (st.library.clone(), st.stopped.clone())
    };
    let todo: Vec<String> = uncached(&dir, &library)
        .into_iter()
        .filter(|p| is_finished_file(p) && stopped.as_ref().is_none_or(|s| !s.contains(&path_key(p))))
        .collect();
    flush_index(&dir);
    if todo.is_empty() {
        maybe_prune(app);
    } else {
        enqueue(app, todo);
    }
}

/// Deletes cache files of files that left the library. Idle only, and rarely.
fn maybe_prune(app: &AppHandle) {
    let library = {
        let mut st = lock();
        let due = st.last_prune.is_none_or(|t| t.elapsed() >= PRUNE_EVERY);
        if st.running || !st.pending.is_empty() || flight::any_active() || !due {
            return;
        }
        st.last_prune = Some(Instant::now());
        st.library.clone()
    };
    if let Some(dir) = cache_dir(app) {
        prune(&dir, &library);
    }
}

/// Re-runs the uncached pass: when leveling is switched on, and when the download tools finish
/// installing (files the worker could not measure without ffmpeg).
pub fn requeue_uncached(app: &AppHandle) {
    lock().failed.clear();
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || queue_uncached(&app));
}

fn enqueue(app: &AppHandle, paths: Vec<String>) {
    let start = {
        let mut st = lock();
        for p in paths {
            let key = path_key(&p);
            if st.failed.contains(&key) {
                continue;
            }
            if st.queued.insert(key) {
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
        let (next, cancelled) = {
            let mut st = lock();
            let cancelled = st.cancel;
            let next = if cancelled { None } else { st.pending.pop_front() };
            if next.is_none() {
                finish_batch(&mut st);
            }
            (next, cancelled)
        };
        let Some(path) = next else {
            if let Some(d) = dir.as_deref() {
                flush_index(d);
            }
            let _ = app.emit(PROGRESS_EVENT, ());
            if !cancelled {
                let app = app.clone();
                tauri::async_runtime::spawn_blocking(move || maybe_prune(&app));
            }
            return;
        };
        let stem = dir.as_deref().and_then(|d| cache_stem(d, Path::new(&path)));
        let was_cached = is_cached(stem.as_deref());
        let started = Instant::now();
        let result = if was_cached { None } else { Some(measure_cached(&app, &path, Lane::Background).await) };
        if let Some(Err(e)) = &result {
            // Missing tool or a failed spawn: every following file would fail the same way. The
            // path stays uncached, so the next pass picks it up again.
            crate::rf_log!("loudness", log::Level::Debug, "background measure stopped: {e}");
            finish_batch(&mut lock());
            let _ = app.emit(PROGRESS_EVENT, ());
            return;
        }
        if let (Some(Ok(Measured::Profile(_))), Some(d)) = (&result, dir.as_deref()) {
            note_speed(d, started.elapsed().as_secs_f32());
        }
        {
            let mut st = lock();
            let key = path_key(&path);
            st.queued.remove(&key);
            st.batch_done += 1;
            match result {
                Some(Ok(Measured::Unreadable)) => {
                    st.failed.insert(key);
                }
                Some(Ok(Measured::Profile(_) | Measured::NoAudio)) => {
                    if let Some(m) = st.measured.as_mut() {
                        *m += 1;
                    }
                }
                _ => {}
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
    /// Rest between background files, seconds.
    pub pause_sec: f32,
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
        pause_sec: PAUSE_BETWEEN_FILES.as_secs_f32(),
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
                let n = library.len() - uncached(&dir, &library).len();
                flush_index(&dir);
                n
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
    let library = {
        let mut st = lock();
        st.failed.clear();
        st.stopped = None;
        st.library.clone()
    };
    let todo = tauri::async_runtime::spawn_blocking(move || {
        let todo: Vec<String> = uncached(&dir, &library).into_iter().filter(|p| is_finished_file(p)).collect();
        flush_index(&dir);
        todo
    })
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
        st.stopped = Some(st.library.iter().map(|p| path_key(p)).collect());
    }
}

/// Mirrors Settings > Playback > Volume leveling being on. Turning it on queues everything that
/// was added or left unmeasured while it was off.
#[tauri::command]
pub fn loudness_set_auto(app: AppHandle, enabled: bool) {
    let was = AUTO.swap(enabled, Ordering::Relaxed);
    if enabled && !was {
        lock().stopped = None;
        requeue_uncached(&app);
    }
}
