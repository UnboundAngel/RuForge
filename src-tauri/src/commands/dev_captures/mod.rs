//! Dev-only Bug screenshots. Every command takes capture names (never paths), validates them in
//! `names`, and runs only in a debug build from the main webview.

#[cfg(windows)]
mod capture_win;
mod drag;
mod edit;
mod names;
mod store;
mod thumb;
mod write;

use std::path::PathBuf;

use serde::Serialize;
use tauri::ipc::{Request, Response};
use tauri::{AppHandle, Manager, Webview};

use names::PNG;
use write::DevCaptureWriteResult;

const CAPTURES_SUBDIR: &str = "dev-captures";
const TRASH_MAX_AGE_MS: u64 = 7 * 24 * 60 * 60 * 1000;
const AGENT_KEEP: usize = 24;
const AGENT_MAX_AGE_MS: u64 = 48 * 60 * 60 * 1000;

/// Decoding a 4K PNG costs tens of MB, so a grid of tiles must not decode all at once.
static THUMB_GATE: tokio::sync::Semaphore = tokio::sync::Semaphore::const_new(2);

#[cfg(not(target_os = "linux"))]
fn resolve_main_window(app: &AppHandle) -> Result<tauri::Window, String> {
    app.get_window("main")
        .ok_or_else(|| "main window not found".to_string())
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DevCaptureEntry {
    pub path: String,
    pub name: String,
    pub modified_ms: u64,
    pub bytes: u64,
    pub kind: &'static str,
    pub original_path: Option<String>,
    pub has_marks: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DevCaptureScreenshotResult {
    pub path: String,
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub modified_ms: u64,
}

fn ensure_dev_main(webview: &Webview) -> Result<(), String> {
    names::check_caller(cfg!(debug_assertions), webview.label())
}

pub fn dev_captures_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join(CAPTURES_SUBDIR);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// The gate plus the folder, which every command below starts with.
fn gated_dir(app: &AppHandle, webview: &Webview) -> Result<PathBuf, String> {
    ensure_dev_main(webview)?;
    dev_captures_dir(app)
}

#[tauri::command]
pub fn dev_captures_folder_path(app: AppHandle, webview: Webview) -> Result<String, String> {
    Ok(gated_dir(&app, &webview)?.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn list_dev_captures(app: AppHandle, webview: Webview) -> Result<Vec<DevCaptureEntry>, String> {
    let dir = gated_dir(&app, &webview)?;
    for old in store::old_batches(&dir, now_ms(), TRASH_MAX_AGE_MS) {
        let _ = ::trash::delete(old);
    }

    let mut entries: Vec<DevCaptureEntry> = Vec::new();
    for entry in std::fs::read_dir(&dir).map_err(|e| e.to_string())?.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        if !entry.file_type().is_ok_and(|t| t.is_file()) || !names::is_capture_name(&name) {
            continue;
        }
        let path = entry.path();
        let original = store::original_path(&dir, &name);
        entries.push(DevCaptureEntry {
            modified_ms: store::modified_ms(&path),
            bytes: entry.metadata().map_or(0, |m| m.len()),
            path: path.to_string_lossy().into_owned(),
            kind: if name.to_ascii_lowercase().ends_with(".mp4") { "mp4" } else { "png" },
            original_path: original.is_file().then(|| original.to_string_lossy().into_owned()),
            has_marks: store::marks_path(&dir, &name).is_file(),
            name,
        });
    }
    let now = now_ms();
    let stale = {
        let items: Vec<(&str, u64)> = entries.iter().map(|e| (e.name.as_str(), e.modified_ms)).collect();
        store::agent_prune(&items, now, AGENT_KEEP, AGENT_MAX_AGE_MS)
    };
    if !stale.is_empty() && store::trash(&dir, &stale, &now.to_string()).is_ok() {
        entries.retain(|e| !stale.contains(&e.name));
    }
    entries.sort_by(|a, b| b.modified_ms.cmp(&a.modified_ms));
    Ok(entries)
}

#[tauri::command]
pub async fn dev_capture_thumb(app: AppHandle, webview: Webview, name: String) -> Result<String, String> {
    let dir = gated_dir(&app, &webview)?;
    let source = names::capture_file(&dir, &name, names::BOTH)?;
    let _permit = THUMB_GATE.acquire().await.map_err(|e| e.to_string())?;
    let thumb = tauri::async_runtime::spawn_blocking(move || thumb::ensure(&dir, &name, &source))
        .await
        .map_err(|e| e.to_string())??;
    Ok(thumb.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn read_dev_capture_png(app: AppHandle, webview: Webview, name: String) -> Result<Response, String> {
    let file = names::capture_file(&gated_dir(&app, &webview)?, &name, PNG)?;
    std::fs::read(file).map(Response::new).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn write_dev_capture_png(
    app: AppHandle,
    webview: Webview,
    request: Request<'_>,
) -> Result<DevCaptureWriteResult, String> {
    write::write_png(&gated_dir(&app, &webview)?, &request)
}

#[tauri::command]
pub fn read_dev_capture_marks(app: AppHandle, webview: Webview, name: String) -> Result<Option<String>, String> {
    edit::read_marks(&gated_dir(&app, &webview)?, &name)
}

#[tauri::command]
pub fn write_dev_capture_marks(app: AppHandle, webview: Webview, name: String, json: String) -> Result<(), String> {
    edit::write_marks(&gated_dir(&app, &webview)?, &name, &json)
}

/// Returns the restored file's new mtime.
#[tauri::command]
pub fn revert_dev_capture(app: AppHandle, webview: Webview, name: String) -> Result<u64, String> {
    edit::revert(&gated_dir(&app, &webview)?, &name)
}

#[tauri::command]
pub fn reveal_dev_capture(app: AppHandle, webview: Webview, name: String) -> Result<(), String> {
    let file = names::capture_file(&gated_dir(&app, &webview)?, &name, names::BOTH)?;
    if !file.is_file() {
        return Err("capture not found".into());
    }
    tauri_plugin_opener::reveal_item_in_dir(file).map_err(|e| e.to_string())
}

/// Moves captures to `.trash/<batch>/` and returns the batch id for `restore_dev_captures`.
#[tauri::command]
pub fn trash_dev_captures(app: AppHandle, webview: Webview, names: Vec<String>) -> Result<String, String> {
    let batch = now_ms().to_string();
    store::trash(&gated_dir(&app, &webview)?, &names, &batch)?;
    Ok(batch)
}

/// Returns the names that could not come back because the name was taken again.
#[tauri::command]
pub fn restore_dev_captures(app: AppHandle, webview: Webview, batch: String) -> Result<Vec<String>, String> {
    store::restore(&gated_dir(&app, &webview)?, &batch)
}

#[tauri::command]
pub fn start_dev_capture_file_drag(app: AppHandle, webview: Webview, names: Vec<String>) -> Result<(), String> {
    drag::start(&app, &gated_dir(&app, &webview)?, &names)
}

#[cfg(windows)]
#[tauri::command]
pub fn capture_main_window_dev(
    app: AppHandle,
    webview: Webview,
    context_label: String,
) -> Result<DevCaptureScreenshotResult, String> {
    ensure_dev_main(&webview)?;
    let window = resolve_main_window(&app)?;
    capture_win::capture_main_window_dev(&window, app, context_label)
}

#[cfg(not(windows))]
#[tauri::command]
pub fn capture_main_window_dev(
    _app: AppHandle,
    webview: Webview,
    _context_label: String,
) -> Result<DevCaptureScreenshotResult, String> {
    ensure_dev_main(&webview)?;
    Err("native dev capture is windows-only".to_string())
}
