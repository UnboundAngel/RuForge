use std::collections::HashMap;
use std::future::Future;
use std::path::Path;
use std::sync::{Arc, OnceLock};

use tauri::{AppHandle, Emitter};
use tauri_plugin_shell::process::CommandChild;
use tokio::sync::{Mutex, Semaphore};

use crate::library::path_access::allow_path;
use crate::process_tree::kill_shell_child_tree;
use crate::utils::{duration_from_ytdlp_info_json, thumb_dir_for_stem, POSTER_FILE, THUMB_DIR_NAME};

mod delete;
mod sprites;
mod subtitles;
mod trash_failure;

use sprites::{
    collect_sprite_paths, emit_scrub_sprite_event, preview_sprites_complete, sprite_cell_overlay,
    sprite_sheet_path, tail_sprite_cell_index, SPRITE_CELL_H, SPRITE_CELL_W,
};
pub use sprites::scrub_sprites_complete_for_path;
pub use delete::{
    delete_media, delete_media_batch, DeleteMediaBatchProgress, DeleteMediaResult,
    DELETE_MEDIA_BATCH_PROGRESS_EVENT,
};
pub use subtitles::{get_subtitle_tracks, read_local_subtitle_vtt, SubtitleTrack};

struct FfmpegVideoSlot {
    lock: Arc<Mutex<()>>,
    child: Arc<Mutex<Option<CommandChild>>>,
}

/// One ffmpeg pipeline at a time per video path (avoids overlapping sidecars from
/// Strict Mode double-mounts, main + mini player, or poster backfill + scrubber extract).
static FFMPEG_PER_VIDEO: OnceLock<Mutex<HashMap<String, Arc<FfmpegVideoSlot>>>> = OnceLock::new();

static FFMPEG_FLEET_PERMITS: OnceLock<usize> = OnceLock::new();
static FFMPEG_FLEET: OnceLock<Arc<Semaphore>> = OnceLock::new();

fn ffmpeg_fleet_max_permits() -> usize {
    *FFMPEG_FLEET_PERMITS.get_or_init(|| {
        std::thread::available_parallelism()
            .map(|n| (n.get() / 2).max(1))
            .unwrap_or(1)
    })
}

fn ffmpeg_fleet_semaphore() -> &'static Arc<Semaphore> {
    FFMPEG_FLEET.get_or_init(|| Arc::new(Semaphore::new(ffmpeg_fleet_max_permits())))
}

struct FfmpegFleetGuard {
    sem: Arc<Semaphore>,
    max: usize,
    permit: Option<tokio::sync::OwnedSemaphorePermit>,
}

impl Drop for FfmpegFleetGuard {
    fn drop(&mut self) {
        self.permit.take();
        let avail = self.sem.available_permits();
        crate::rf_log!(
            "media.ffmpeg",
            log::Level::Info,
            "ffmpeg fleet: released (max={} avail={avail} in_flight={})",
            self.max,
            self.max.saturating_sub(avail)
        );
    }
}

fn ffmpeg_args_with_thread_cap(args: Vec<&str>) -> Vec<String> {
    if args.iter().any(|a| *a == "-threads") {
        return args.into_iter().map(str::to_string).collect();
    }
    let mut out = Vec::with_capacity(args.len() + 2);
    let mut inserted = false;
    for arg in args {
        out.push(arg.to_string());
        if !inserted && arg == "-nostdin" {
            out.push("-threads".to_string());
            out.push("1".to_string());
            inserted = true;
        }
    }
    if !inserted {
        out.insert(0, "1".to_string());
        out.insert(0, "-threads".to_string());
    }
    out
}

fn ffmpeg_slot_map() -> &'static Mutex<HashMap<String, Arc<FfmpegVideoSlot>>> {
    FFMPEG_PER_VIDEO.get_or_init(|| Mutex::new(HashMap::new()))
}

fn is_windows_shaped(path: &str) -> bool {
    let b = path.as_bytes();
    let drive = b.len() >= 3 && b[0].is_ascii_alphabetic() && b[1] == b':' && matches!(b[2], b'\\' | b'/');
    drive || path.starts_with("\\\\") || path.starts_with("//")
}

/// Same key as TS `mediaPathKey`. Windows paths ignore case and mix slashes, so they fold; a Linux
/// path is exact, since /M/song.mp3 and /M/Song.mp3 are two files there and deleting one must not
/// drop the other or stop its ffmpeg job.
pub(crate) fn normalize_media_key(path: &str) -> String {
    if cfg!(windows) || is_windows_shaped(path) {
        path.replace('/', "\\").to_lowercase()
    } else {
        path.to_string()
    }
}

async fn ffmpeg_slot_for(video_path: &str) -> Arc<FfmpegVideoSlot> {
    let key = normalize_media_key(video_path);
    let mut map = ffmpeg_slot_map().lock().await;
    map.entry(key)
        .or_insert_with(|| {
            Arc::new(FfmpegVideoSlot {
                lock: Arc::new(Mutex::new(())),
                child: Arc::new(Mutex::new(None)),
            })
        })
        .clone()
}

/// Stop any in-flight RuForge ffmpeg sidecar for this file (preview sprites / poster).
pub async fn cancel_ffmpeg_for_video(video_path: &str) {
    let key = normalize_media_key(video_path);
    let slot = {
        let map = ffmpeg_slot_map().lock().await;
        map.get(&key).cloned()
    };
    let Some(slot) = slot else {
        return;
    };
    let child = slot.child.lock().await.take();
    if let Some(child) = child {
        kill_shell_child_tree(child);
    }
}

async fn with_per_video_ffmpeg_lock<F, Fut, T>(video_path: &str, run: F) -> T
where
    F: FnOnce(Arc<FfmpegVideoSlot>) -> Fut,
    Fut: Future<Output = T>,
{
    let slot = ffmpeg_slot_for(video_path).await;
    let _guard = slot.lock.lock().await;
    run(slot.clone()).await
}

/// Caller must already hold `slot.lock` (via [`with_per_video_ffmpeg_lock`]).
/// Fleet permit is acquired here (per spawn), not in the per-video lock: one file's
/// multi-step pipeline must not hold a fleet slot across its tail-patch loop.
/// Uses [`Command::output`] (same as ffprobe) so the sidecar always drains and exits cleanly;
/// the spawn + event-channel path could hang with a live ffmpeg child and no Terminated event.
async fn run_ffmpeg_sidecar_unlocked(
    app: &AppHandle,
    _slot: &Arc<FfmpegVideoSlot>,
    args: Vec<&str>,
) -> Result<(), String> {
    let sem = ffmpeg_fleet_semaphore();
    let max = ffmpeg_fleet_max_permits();
    if sem.available_permits() == 0 {
        crate::rf_log!(
            "media.ffmpeg",
            log::Level::Info,
            "ffmpeg fleet: waiting for permit (max={max} avail=0 in_flight={max})"
        );
    }
    let permit = sem
        .clone()
        .acquire_owned()
        .await
        .map_err(|e| format!("ffmpeg fleet semaphore closed: {e}"))?;
    let _fleet = FfmpegFleetGuard {
        sem: Arc::clone(sem),
        max,
        permit: Some(permit),
    };
    let in_flight = max.saturating_sub(sem.available_permits());
    crate::rf_log!(
        "media.ffmpeg",
        log::Level::Info,
        "ffmpeg fleet: acquired (max={max} avail={} in_flight={in_flight})",
        sem.available_permits()
    );

    let argv = ffmpeg_args_with_thread_cap(args);
    let argv_refs: Vec<&str> = argv.iter().map(String::as_str).collect();
    let cmd = crate::tools::tool_command(app, crate::tools::paths::Tool::Ffmpeg)?.args(argv_refs);
    let output = crate::child_job::output(cmd)
        .await
        .map_err(|e| format!("Failed to run ffmpeg sidecar: {}", e))?;

    if output.status.success() {
        Ok(())
    } else {
        let err = String::from_utf8_lossy(&output.stderr);
        let msg = err.trim();
        Err(if msg.is_empty() {
            "ffmpeg sidecar failed".into()
        } else {
            format!("ffmpeg sidecar failed: {}", msg)
        })
    }
}

const POPULATED_CELL_MIN_BYTES: u64 = 800;

async fn crop_sprite_cell_jpeg(
    app: &AppHandle,
    slot: &Arc<FfmpegVideoSlot>,
    sheet_path: &Path,
    overlay_x: u32,
    overlay_y: u32,
    dest: &Path,
) -> Result<(), String> {
    let sheet_str = sheet_path.to_str().ok_or("Bad sprite path")?;
    let dest_str = dest.to_str().ok_or("Bad crop path")?;
    let crop = format!("crop={SPRITE_CELL_W}:{SPRITE_CELL_H}:{overlay_x}:{overlay_y}");
    run_ffmpeg_sidecar_unlocked(
        app,
        slot,
        vec![
            "-hide_banner",
            "-nostdin",
            "-loglevel",
            "error",
            "-y",
            "-i",
            sheet_str,
            "-vf",
            &crop,
            "-q:v",
            "5",
            dest_str,
        ],
    )
    .await
}

async fn is_sprite_cell_populated(
    app: &AppHandle,
    slot: &Arc<FfmpegVideoSlot>,
    thumb_dir: &Path,
    sheet_path: &Path,
    overlay_x: u32,
    overlay_y: u32,
) -> Result<bool, String> {
    if !sheet_path.is_file() {
        return Ok(false);
    }
    let probe = thumb_dir.join("_cell_probe.jpg");
    crop_sprite_cell_jpeg(app, slot, sheet_path, overlay_x, overlay_y, &probe).await?;
    let populated = std::fs::metadata(&probe)
        .map(|m| m.len() > POPULATED_CELL_MIN_BYTES)
        .unwrap_or(false);
    let _ = std::fs::remove_file(&probe);
    Ok(populated)
}

async fn ensure_sprite_sheet(
    app: &AppHandle,
    slot: &Arc<FfmpegVideoSlot>,
    sprite_path: &Path,
) -> Result<(), String> {
    if sprite_path.is_file() {
        return Ok(());
    }
    let sprite_str = sprite_path.to_str().ok_or("Bad sprite path")?;
    run_ffmpeg_sidecar_unlocked(
        app,
        slot,
        vec![
            "-hide_banner",
            "-nostdin",
            "-loglevel",
            "error",
            "-y",
            "-f",
            "lavfi",
            "-i",
            "color=c=black:s=1600x900",
            "-strict",
            "unofficial",
            "-frames:v",
            "1",
            "-q:v",
            "5",
            sprite_str,
        ],
    )
    .await
}

async fn trailing_sprite_cells_to_patch(
    app: &AppHandle,
    slot: &Arc<FfmpegVideoSlot>,
    thumb_dir: &Path,
    tail_end: usize,
) -> Result<Vec<usize>, String> {
    let mut out = Vec::new();
    for cell_idx in (0..=tail_end).rev() {
        let (sheet_idx, overlay_x, overlay_y) = sprite_cell_overlay(cell_idx);
        let sheet_path = sprite_sheet_path(thumb_dir, sheet_idx);
        if is_sprite_cell_populated(app, slot, thumb_dir, &sheet_path, overlay_x, overlay_y).await?
        {
            break;
        }
        out.push(cell_idx);
    }
    out.reverse();
    Ok(out)
}

async fn patch_trailing_sprite_cells(
    app: &AppHandle,
    slot: &Arc<FfmpegVideoSlot>,
    video_path: &str,
    thumb_dir: &Path,
    duration_secs: f64,
) -> Result<(), String> {
    let tail_end = match tail_sprite_cell_index(duration_secs) {
        Some(i) => i,
        None => return Ok(()),
    };
    let cells = trailing_sprite_cells_to_patch(app, slot, thumb_dir, tail_end).await?;
    if cells.is_empty() {
        return Ok(());
    }

    let sprite_tmp = thumb_dir.join("_sprite_patch.jpg");
    let sprite_tmp_str = sprite_tmp.to_str().ok_or("Bad sprite temp path")?;

    for cell_idx in cells {
        let (sheet_idx, overlay_x, overlay_y) = sprite_cell_overlay(cell_idx);
        let sprite_path = sprite_sheet_path(thumb_dir, sheet_idx);
        let tail_tmp = thumb_dir.join(format!("_tail_cell_{cell_idx:03}.jpg"));
        let tail_tmp_str = tail_tmp.to_str().ok_or("Bad tail temp path")?;
        let seek_str = format!("{:.3}", cell_idx as f64 * 5.0);

        run_ffmpeg_sidecar_unlocked(
            app,
            slot,
            vec![
                "-hide_banner",
                "-nostdin",
                "-loglevel",
                "error",
                "-y",
                "-ss",
                &seek_str,
                "-i",
                video_path,
                "-frames:v",
                "1",
                "-vf",
                "scale=160:90",
                "-q:v",
                "5",
                tail_tmp_str,
            ],
        )
        .await?;

        ensure_sprite_sheet(app, slot, &sprite_path).await?;

        let overlay = format!(
            "[1:v]scale=160:90[thumb];[0:v][thumb]overlay={}:{}",
            overlay_x, overlay_y
        );
        let sprite_str = sprite_path.to_str().ok_or("Bad sprite path")?;

        run_ffmpeg_sidecar_unlocked(
            app,
            slot,
            vec![
                "-hide_banner",
                "-nostdin",
                "-loglevel",
                "error",
                "-y",
                "-i",
                sprite_str,
                "-i",
                tail_tmp_str,
                "-filter_complex",
                &overlay,
                "-q:v",
                "5",
                sprite_tmp_str,
            ],
        )
        .await?;

        std::fs::rename(&sprite_tmp, &sprite_path).map_err(|e| e.to_string())?;
        let _ = std::fs::remove_file(&tail_tmp);
    }

    Ok(())
}

async fn write_poster_jpeg(
    app: &AppHandle,
    slot: &Arc<FfmpegVideoSlot>,
    video_path: &str,
    dest: &std::path::Path,
) -> Result<(), String> {
    let dest_str = dest.to_str().ok_or("Invalid poster path")?;
    run_ffmpeg_sidecar_unlocked(
        app,
        slot,
        vec![
            "-hide_banner",
            "-nostdin",
            "-loglevel",
            "error",
            "-y",
            "-ss",
            "0.1",
            "-i",
            video_path,
            "-frames:v",
            "1",
            "-q:v",
            "3",
            dest_str,
        ],
    )
    .await
    .map_err(|_| "ffmpeg sidecar failed to write poster.jpg".to_string())
}

#[tauri::command]
pub async fn ensure_poster_if_missing(app: AppHandle, video_path: String) -> Result<(), String> {
    allow_path(&app, &video_path)?;
    let vk = video_path.clone();
    with_per_video_ffmpeg_lock(&vk, |slot| {
        let app = app.clone();
        let video_path = video_path;
        async move { ensure_poster_if_missing_inner(app, video_path, slot).await }
    })
    .await
}

async fn ensure_poster_if_missing_inner(
    app: AppHandle,
    video_path: String,
    slot: Arc<FfmpegVideoSlot>,
) -> Result<(), String> {
    let video_file_path = Path::new(&video_path);
    if !video_file_path.is_file() {
        return Ok(());
    }
    let video_dir = video_file_path.parent().ok_or("Invalid video path")?;
    let video_name = video_file_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("unknown");
    let thumb_root = video_dir.join(THUMB_DIR_NAME);
    let thumb_dir = thumb_dir_for_stem(video_dir, video_name);
    let poster_dest = thumb_dir.join(POSTER_FILE);
    if poster_dest.is_file() {
        return Ok(());
    }

    let duration_secs = duration_from_ytdlp_info_json(video_file_path);
    if preview_sprites_complete(&thumb_dir, duration_secs) {
        return Ok(());
    }

    if !thumb_root.exists() {
        std::fs::create_dir_all(&thumb_root).map_err(|e| e.to_string())?;
        #[cfg(target_os = "windows")]
        {
            crate::no_console::hide_path(&thumb_root);
        }
    }
    std::fs::create_dir_all(&thumb_dir).map_err(|e| e.to_string())?;
    write_poster_jpeg(&app, &slot, &video_path, &poster_dest).await
}

fn list_existing_sprite_paths(thumb_dir: &Path) -> Vec<String> {
    collect_sprite_paths(thumb_dir)
        .into_iter()
        .map(|p| p.to_string_lossy().to_string())
        .collect()
}

pub fn list_scrub_sprite_paths_for_video(video_path: &Path) -> Vec<String> {
    let video_dir = match video_path.parent() {
        Some(d) => d,
        None => return Vec::new(),
    };
    let video_name = video_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("unknown");
    let thumb_dir = thumb_dir_for_stem(video_dir, video_name);
    if !thumb_dir.is_dir() {
        return Vec::new();
    }
    list_existing_sprite_paths(&thumb_dir)
}

#[tauri::command]
pub fn list_scrub_sprite_paths(app: AppHandle, video_path: String) -> Result<Vec<String>, String> {
    allow_path(&app, &video_path)?;
    let path = Path::new(&video_path);
    if !path.is_file() {
        return Err("Invalid video path".into());
    }
    Ok(list_scrub_sprite_paths_for_video(path))
}

async fn extract_frames_generate_inner(
    app: AppHandle,
    video_path: String,
    slot: Arc<FfmpegVideoSlot>,
) -> Result<Vec<String>, String> {
    let video_file_path = Path::new(&video_path);
    let video_dir = video_file_path.parent().ok_or("Invalid video path")?;
    let video_name = video_file_path.file_stem().and_then(|s| s.to_str()).unwrap_or("unknown");

    let thumb_root = video_dir.join(THUMB_DIR_NAME);
    let thumb_dir = thumb_dir_for_stem(video_dir, video_name);

    if !thumb_root.exists() {
        std::fs::create_dir_all(&thumb_root).map_err(|e| e.to_string())?;
        #[cfg(target_os = "windows")]
        {
            crate::no_console::hide_path(&thumb_root);
        }
    }

    std::fs::create_dir_all(&thumb_dir).map_err(|e| e.to_string())?;

    let poster_dest = thumb_dir.join(POSTER_FILE);
    let duration_secs = duration_from_ytdlp_info_json(video_file_path);

    if preview_sprites_complete(&thumb_dir, duration_secs) {
        return Ok(list_existing_sprite_paths(&thumb_dir));
    }

    let output_pattern = thumb_dir.join("sprite_%03d.jpg");
    emit_scrub_sprite_event(&app, "scrub-sprites-started", &video_path);

    let output_pattern_str = output_pattern.to_str().ok_or("Bad sprite path")?;
    let ffmpeg_result = run_ffmpeg_sidecar_unlocked(
        &app,
        &slot,
        vec![
            "-hide_banner",
            "-nostdin",
            "-loglevel",
            "error",
            "-skip_frame",
            "nokey",
            "-i",
            video_path.as_str(),
            "-vsync",
            "passthrough",
            "-an",
            "-sn",
            "-dn",
            "-vf",
            "fps=1/5,scale=160:90,tile=10x10",
            "-q:v",
            "5",
            output_pattern_str,
        ],
    )
    .await;

    ffmpeg_result.map_err(|e| format!("Failed to run ffmpeg sidecar: {}", e))?;

    if duration_secs.is_finite() && duration_secs > 0.0 {
        if let Err(e) = patch_trailing_sprite_cells(
            &app,
            &slot,
            video_path.as_str(),
            &thumb_dir,
            duration_secs,
        )
        .await
        {
            log::warn!("scrub sprite tail patch: {e}");
        }
    }

    emit_scrub_sprite_event(&app, "scrub-sprites-finished", &video_path);

    let sprites = collect_sprite_paths(&thumb_dir);
    if sprites.is_empty() {
        return Err("ffmpeg sidecar produced no sprite sheets".to_string());
    }

    if !poster_dest.is_file() {
        let _ = write_poster_jpeg(&app, &slot, &video_path, &poster_dest).await;
    }

    Ok(list_existing_sprite_paths(&thumb_dir))
}

#[tauri::command]
pub async fn extract_frames(
    app: AppHandle,
    video_path: String,
    allow_generate: Option<bool>,
) -> Result<Vec<String>, String> {
    allow_path(&app, &video_path)?;
    let allow_generate = allow_generate.unwrap_or(true);
    let vk = video_path.clone();
    let video_file_path = Path::new(&video_path);
    if !video_file_path.is_file() {
        return Err("Invalid video path".into());
    }
    let video_dir = video_file_path.parent().ok_or("Invalid video path")?;
    let video_name = video_file_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("unknown");
    let thumb_dir = thumb_dir_for_stem(video_dir, video_name);
    let duration_secs = duration_from_ytdlp_info_json(video_file_path);
    let existing = if thumb_dir.is_dir() {
        list_existing_sprite_paths(&thumb_dir)
    } else {
        Vec::new()
    };

    if preview_sprites_complete(&thumb_dir, duration_secs) || !allow_generate {
        return Ok(existing);
    }

    let result = with_per_video_ffmpeg_lock(&vk, |slot| {
        let app = app.clone();
        let video_path = video_path.clone();
        async move { extract_frames_generate_inner(app, video_path, slot).await }
    })
    .await;
    if let Ok(ref paths) = result {
        if !paths.is_empty() {
            let _ = app.emit(
                "scrub-sprites-updated",
                serde_json::json!({ "videoPath": vk }),
            );
        }
    }
    result
}

#[cfg(test)]
mod tests;
