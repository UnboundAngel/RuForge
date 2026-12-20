use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

use tauri::AppHandle;

use super::extract::{self, Job};
use super::fetch::{self, Reporter};
use super::manifest::{self, FfmpegEntry};
use super::paths::{bin_dir, resolve, Tool};
use super::{ytdlp, ERR_INTEGRITY};

static RUNNING: AtomicBool = AtomicBool::new(false);

pub fn is_installing() -> bool {
    RUNNING.load(Ordering::Relaxed)
}

struct RunGuard;

impl Drop for RunGuard {
    fn drop(&mut self) {
        RUNNING.store(false, Ordering::Relaxed);
    }
}

/// Starts the install in the background and returns at once; progress arrives on
/// `tools-install-progress`. A second call while one runs is a no-op.
#[tauri::command]
pub async fn install_tools(app: AppHandle) -> Result<(), String> {
    if RUNNING.swap(true, Ordering::AcqRel) {
        return Ok(());
    }
    tauri::async_runtime::spawn(async move {
        let _guard = RunGuard;
        match run(&app).await {
            Ok(()) => {
                fetch::emit_done(&app);
                crate::commands::loudness::queue::requeue_uncached(&app);
            }
            Err(e) => {
                crate::rf_log!("tools.install", log::Level::Warn, "tools install failed: {}", e);
                fetch::emit_error(&app, e);
            }
        }
    });
    Ok(())
}

async fn run(app: &AppHandle) -> Result<(), String> {
    let mut reporter = Reporter::new(app, 1);
    reporter.emit("checking", None, 0, 0, true);

    let need_ffmpeg = resolve(app, Tool::Ffmpeg).is_none() || resolve(app, Tool::Ffprobe).is_none();
    let need_ytdlp = resolve(app, Tool::YtDlp).is_none();
    if !need_ffmpeg && !need_ytdlp {
        return Ok(());
    }

    let entry = if need_ffmpeg { Some(manifest::load().await?.ffmpeg) } else { None };
    let total = entry.as_ref().map_or(0, |e| e.size) + if need_ytdlp { ytdlp::ESTIMATED_BYTES } else { 0 };
    let mut reporter = Reporter::new(app, total);

    let dir = bin_dir(app)?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;

    if let Some(entry) = entry {
        let want_ffmpeg = resolve(app, Tool::Ffmpeg).is_none();
        let want_ffprobe = resolve(app, Tool::Ffprobe).is_none();
        install_ffmpeg(app, &dir, &entry, want_ffmpeg, want_ffprobe, &mut reporter).await?;
    }
    if need_ytdlp {
        ytdlp::install(app, &mut reporter).await?;
    }
    Ok(())
}

async fn install_ffmpeg(
    app: &AppHandle,
    dir: &Path,
    entry: &FfmpegEntry,
    want_ffmpeg: bool,
    want_ffprobe: bool,
    reporter: &mut Reporter,
) -> Result<(), String> {
    let archive = dir.join(entry.archive.part_name());
    let _ = std::fs::remove_file(&archive);
    let result = download_and_extract(app, dir, &archive, entry, want_ffmpeg, want_ffprobe, reporter).await;
    let _ = std::fs::remove_file(&archive);
    result?;
    reporter.step_done(entry.size);
    Ok(())
}

async fn download_and_extract(
    app: &AppHandle,
    dir: &Path,
    archive: &Path,
    entry: &FfmpegEntry,
    want_ffmpeg: bool,
    want_ffprobe: bool,
    reporter: &mut Reporter,
) -> Result<(), String> {
    let client = fetch::client(app)?;
    let (digest, received) =
        fetch::download(&client, &entry.url, archive, reporter, "ffmpeg", entry.size).await?;
    reporter.emit("verifying", Some("ffmpeg"), received, received, true);
    if digest != entry.sha256 {
        return Err(ERR_INTEGRITY.to_string());
    }
    // The bytes stay counted while it unpacks: base only moves at step_done, so 0 here dropped the bar to 0%.
    reporter.emit("extracting", Some("ffmpeg"), received, received, true);

    let mut jobs: Vec<Job> = Vec::new();
    if want_ffmpeg {
        jobs.push((entry.ffmpeg_path.clone(), dir.join(Tool::Ffmpeg.data_file_name())));
    }
    if want_ffprobe {
        jobs.push((entry.ffprobe_path.clone(), dir.join(Tool::Ffprobe.data_file_name())));
    }
    let archive = archive.to_path_buf();
    let kind = entry.archive;
    tokio::task::spawn_blocking(move || extract::extract(kind, &archive, &jobs))
        .await
        .map_err(|e| e.to_string())?
}
