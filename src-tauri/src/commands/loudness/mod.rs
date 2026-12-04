//! Per-file loudness profile for volume leveling: EBU R128 integrated loudness, true peak and a
//! short-term loudness curve, measured once with ffmpeg and cached on disk by path, size and mtime.
//! Playback asks for a profile on demand; `queue` measures new and existing library files ahead of time.

mod parse;
pub mod queue;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::UNIX_EPOCH;
use tauri::{AppHandle, Manager};
use tokio::sync::Semaphore;

pub(crate) const PROFILE_VERSION: u8 = 1;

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

pub(crate) enum Cached {
    Profile(LoudnessProfile),
    /// Measured before and found no audio stream, so a library pass does not retry it forever.
    NoAudio,
    Miss,
}

pub(crate) enum Measured {
    Profile(LoudnessProfile),
    NoAudio,
    /// ffmpeg could not read it (still being written, locked, corrupt). Not cached.
    Unreadable,
}

pub(crate) fn cache_dir(app: &AppHandle) -> Option<PathBuf> {
    let dir = app.path().app_cache_dir().ok()?.join("loudness");
    std::fs::create_dir_all(&dir).ok()?;
    Some(dir)
}

/// Cache path without the `.json` / `.none` extension.
pub(crate) fn cache_stem(dir: &Path, media: &Path) -> Option<PathBuf> {
    let meta = std::fs::metadata(media).ok()?;
    let mtime = meta.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_secs();
    let mut h = Sha256::new();
    h.update(media.to_string_lossy().to_lowercase().as_bytes());
    h.update(meta.len().to_le_bytes());
    h.update(mtime.to_le_bytes());
    let key: String = h.finalize().iter().take(12).map(|b| format!("{b:02x}")).collect();
    Some(dir.join(key))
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

fn store(stem: Option<&Path>, m: &Measured) {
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

// One on-demand decode at a time: a burst of plays (queue skipping) should not stack ffmpeg runs.
// The background queue has its own single worker, so a play never waits behind it.
fn gate() -> &'static Semaphore {
    static GATE: OnceLock<Semaphore> = OnceLock::new();
    GATE.get_or_init(|| Semaphore::new(1))
}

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

/// Measures `media` unless a cached result exists, caching what it finds.
pub(crate) async fn measure_cached(app: &AppHandle, media: &str, background: bool) -> Result<Measured, String> {
    let stem = cache_dir(app).and_then(|d| cache_stem(&d, Path::new(media)));
    match lookup(stem.as_deref()) {
        Cached::Profile(p) => return Ok(Measured::Profile(p)),
        Cached::NoAudio => return Ok(Measured::NoAudio),
        Cached::Miss => {}
    }
    let m = measure(app, media, background).await?;
    store(stem.as_deref(), &m);
    Ok(m)
}

/// `None` when the file has no audio or ffmpeg cannot read it; the player then leaves volume alone.
#[tauri::command]
pub async fn get_loudness_profile(app: AppHandle, path: String) -> Result<Option<LoudnessProfile>, String> {
    let stem = cache_dir(&app).and_then(|d| cache_stem(&d, Path::new(&path)));
    match lookup(stem.as_deref()) {
        Cached::Profile(p) => return Ok(Some(p)),
        Cached::NoAudio => return Ok(None),
        Cached::Miss => {}
    }
    let _permit = gate().acquire().await.map_err(|e| e.to_string())?;
    // Another call may have measured this file while we waited for the gate.
    Ok(match measure_cached(&app, &path, false).await? {
        Measured::Profile(p) => Some(p),
        _ => None,
    })
}
