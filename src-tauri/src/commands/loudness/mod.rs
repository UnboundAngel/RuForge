//! Per-file loudness profile for volume leveling: EBU R128 integrated loudness, true peak and a
//! short-term loudness curve, measured once with ffmpeg and cached on disk by file content (see `cache`).
//! Playback asks for a profile on demand; `queue` measures library files ahead of time.

mod cache;
mod flight;
mod parse;
pub mod queue;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::OnceLock;
use tauri::AppHandle;
use tokio::sync::Semaphore;

use cache::{cache_dir, cache_stem, lookup, store, Cached};

pub(crate) const PROFILE_VERSION: u8 = 1;
/// What `get_loudness_profile` returns when the file could not be measured right now: not cached,
/// so the caller keeps its unmeasured gain and asks again later.
const ERR_UNAVAILABLE: &str = "unavailable";
/// A newer play request replaced this one before it started decoding.
const ERR_SUPERSEDED: &str = "superseded";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoudnessProfile {
    pub v: u8,
    /// LUFS.
    pub integrated: f32,
    /// LU.
    pub lra: f32,
    /// dBTP.
    pub true_peak: f32,
    /// Seconds per curve point.
    pub step: f32,
    /// Short-term (3s) loudness per step, tenths of LUFS.
    pub short_term: Vec<i16>,
    /// Loudest momentary (400ms) reading inside each step, tenths of LUFS.
    pub momentary_max: Vec<i16>,
}

pub(crate) enum Measured {
    Profile(LoudnessProfile),
    NoAudio,
    /// ffmpeg could not read it (still being written, locked, corrupt). Not cached.
    Unreadable,
}

/// Stable across builds (unlike `DefaultHasher`), since digests are persisted. Case-insensitive on Windows only.
pub(crate) fn path_digest(path: &str, tail: &[u8]) -> [u8; 32] {
    let mut h = Sha256::new();
    // Windows paths are case-insensitive; Linux ones are not, and must not share cached results.
    if cfg!(windows) {
        h.update(path.to_lowercase().as_bytes());
    } else {
        h.update(path.as_bytes());
    }
    h.update(tail);
    h.finalize().into()
}

#[derive(Clone, Copy)]
pub(crate) enum Lane {
    /// The queue's own single worker.
    Background,
    /// A playback request, tagged with the play generation it was issued in.
    Demand(u64),
}

// One on-demand decode at a time: a burst of plays (queue skipping) should not stack ffmpeg runs.
// The background queue has its own single worker, so a play never waits behind it.
fn gate() -> &'static Semaphore {
    static GATE: OnceLock<Semaphore> = OnceLock::new();
    GATE.get_or_init(|| Semaphore::new(1))
}

/// Bumped by every real play request. A request tagged with an older value has been skipped past.
static PLAY_GEN: AtomicU64 = AtomicU64::new(0);

pub(crate) async fn measure(app: &AppHandle, media: &str, background: bool) -> Result<Measured, String> {
    let mut args: Vec<&str> = vec!["-hide_banner", "-nostats", "-v", "info", "-vn", "-sn", "-dn"];
    if background {
        args.extend(["-threads", "1", "-filter_threads", "1"]);
    }
    args.extend([
        "-i",
        media,
        "-map",
        "0:a:0",
        "-af",
        "ebur128=peak=true:metadata=1,ametadata=mode=print:file='pipe\\:1'",
        "-f",
        "null",
        "-",
    ]);
    let cmd = crate::tools::tool_command(app, crate::tools::paths::Tool::Ffmpeg)?.args(args);
    let out = if background {
        crate::child_job::output_idle(cmd).await
    } else {
        crate::child_job::output_detached(cmd).await
    }
    .map_err(|e| e.to_string())?;
    let stderr = String::from_utf8_lossy(&out.stderr);
    if !out.status.success() {
        return Ok(if stderr.contains("matches no streams") { Measured::NoAudio } else { Measured::Unreadable });
    }
    let stdout = String::from_utf8_lossy(&out.stdout);
    Ok(match parse::parse(&stdout, &stderr) {
        Some(p) => Measured::Profile(p),
        None => Measured::NoAudio,
    })
}

fn from_cache(c: Cached) -> Option<Measured> {
    match c {
        Cached::Profile(p) => Some(Measured::Profile(p)),
        Cached::NoAudio => Some(Measured::NoAudio),
        Cached::Miss => None,
    }
}

async fn stem_of(dir: Option<PathBuf>, media: &str) -> Option<PathBuf> {
    let dir = dir?;
    let media = PathBuf::from(media);
    tauri::async_runtime::spawn_blocking(move || cache_stem(&dir, &media)).await.ok().flatten()
}

/// Measures `media` unless a cached result exists, caching what it finds. Concurrent requests for the
/// same file share one measurement.
pub(crate) async fn measure_cached(app: &AppHandle, media: &str, lane: Lane) -> Result<Measured, String> {
    let superseded = |lane: Lane| matches!(lane, Lane::Demand(g) if g != PLAY_GEN.load(Ordering::Relaxed));
    let stem = stem_of(cache_dir(app), media).await;
    if let Some(m) = from_cache(lookup(stem.as_deref())) {
        return Ok(m);
    }
    if superseded(lane) {
        return Err(ERR_SUPERSEDED.into());
    }
    let _flight = flight::enter(media).await;
    let _permit = match lane {
        Lane::Demand(_) => Some(gate().acquire().await.map_err(|e| e.to_string())?),
        Lane::Background => None,
    };
    // Another request may have measured this file while we waited.
    if let Some(m) = from_cache(lookup(stem.as_deref())) {
        return Ok(m);
    }
    if superseded(lane) {
        return Err(ERR_SUPERSEDED.into());
    }
    let m = measure(app, media, matches!(lane, Lane::Background)).await?;
    store(stem.as_deref(), &m);
    Ok(m)
}

/// `Some` is a profile, `None` is a file with no audio stream (cached). `Err("unavailable")` means
/// it could not be measured now (tool missing, locked or unreadable file, ffmpeg error) and nothing
/// was cached. `Err("superseded")` means a newer play request replaced this one before decoding began.
/// `prefetch` marks a look-ahead for the next track: it never supersedes the track being played.
#[tauri::command]
pub async fn get_loudness_profile(
    app: AppHandle,
    path: String,
    prefetch: Option<bool>,
) -> Result<Option<LoudnessProfile>, String> {
    let generation = if prefetch.unwrap_or(false) {
        PLAY_GEN.load(Ordering::Relaxed)
    } else {
        PLAY_GEN.fetch_add(1, Ordering::Relaxed) + 1
    };
    match measure_cached(&app, &path, Lane::Demand(generation)).await {
        Ok(Measured::Profile(p)) => Ok(Some(p)),
        Ok(Measured::NoAudio) => Ok(None),
        Ok(Measured::Unreadable) => Err(ERR_UNAVAILABLE.into()),
        Err(e) if e == ERR_SUPERSEDED => Err(e),
        Err(e) => {
            crate::rf_log!("loudness", log::Level::Debug, "profile unavailable: {e}");
            Err(ERR_UNAVAILABLE.into())
        }
    }
}
