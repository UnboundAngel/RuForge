use std::path::{Path, PathBuf};

use tauri::{AppHandle, Emitter};

use crate::utils::thumb_dir_for_stem;

/// Matches `fps=1/5` × `tile=10x10`: 100 frames per sheet, 5 seconds per frame → 500s video span per sheet.
fn sprite_sheets_required(duration_secs: f64) -> usize {
    const SECONDS_PER_SHEET: f64 = 500.0;
    if !duration_secs.is_finite() || duration_secs <= 0.0 {
        return 1;
    }
    ((duration_secs / SECONDS_PER_SHEET).ceil() as usize).max(1)
}

pub(super) fn preview_sprites_complete(thumb_dir: &Path, duration_secs: f64) -> bool {
    let n = collect_sprite_paths(thumb_dir).len();
    n >= sprite_sheets_required(duration_secs)
}

pub fn scrub_sprites_complete_for_path(video_path: &Path, duration_secs: f64) -> bool {
    let video_dir = match video_path.parent() {
        Some(d) => d,
        None => return false,
    };
    let video_name = video_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("unknown");
    let thumb_dir = thumb_dir_for_stem(video_dir, video_name);
    preview_sprites_complete(&thumb_dir, duration_secs)
}

pub(super) fn emit_scrub_sprite_event(app: &AppHandle, event: &str, video_path: &str) {
    let _ = app.emit(event, serde_json::json!({ "videoPath": video_path }));
}

pub(super) fn tail_sprite_cell_index(duration_secs: f64) -> Option<usize> {
    if !duration_secs.is_finite() || duration_secs <= 0.0 {
        return None;
    }
    Some((duration_secs / 5.0).floor() as usize)
}

pub(super) const SPRITE_CELL_W: u32 = 160;
pub(super) const SPRITE_CELL_H: u32 = 90;

pub(super) fn sprite_cell_overlay(cell_idx: usize) -> (usize, u32, u32) {
    let sheet_idx = cell_idx / 100;
    let cell_in_sheet = cell_idx % 100;
    let overlay_x = (cell_in_sheet % 10) as u32 * SPRITE_CELL_W;
    let overlay_y = (cell_in_sheet / 10) as u32 * SPRITE_CELL_H;
    (sheet_idx, overlay_x, overlay_y)
}

pub(super) fn sprite_sheet_path(thumb_dir: &Path, sheet_idx: usize) -> PathBuf {
    thumb_dir.join(format!("sprite_{:03}.jpg", sheet_idx + 1))
}

pub(super) fn collect_sprite_paths(thumb_dir: &std::path::Path) -> Vec<std::path::PathBuf> {
    let mut out = Vec::new();
    if let Ok(rd) = std::fs::read_dir(thumb_dir) {
        for e in rd.flatten() {
            let p = e.path();
            let Some(fname) = p.file_name().and_then(|s| s.to_str()) else {
                continue;
            };
            if fname.starts_with("sprite_") && fname.ends_with(".jpg") {
                out.push(p);
            }
        }
    }
    out.sort();
    out
}
