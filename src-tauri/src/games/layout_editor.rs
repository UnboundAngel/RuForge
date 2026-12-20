//! Full-monitor layout editor window. Hides main while open; the webview sends a corner/size
//! result back and we restore main.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{
    AppHandle, Emitter, EventTarget, Manager, PhysicalPosition, PhysicalSize, WindowEvent,
};

use crate::app_window::{build_app_window, overlay_window_builder};
use crate::window_classname::OBS_COMPAT_WINDOW_CLASSNAME;

pub const LAYOUT_EDITOR_LABEL: &str = "layout-editor";
pub const LAYOUT_EDITOR_FINISHED_EVENT: &str = "layout-editor-finished";

static CREATE_LOCK: Mutex<()> = Mutex::new(());
static SESSION: Mutex<Option<LayoutEditorSession>> = Mutex::new(None);
static ACTIVE: AtomicBool = AtomicBool::new(false);

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LayoutEditorLayout {
    pub corner: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub x: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub y: Option<f64>,
    pub width: f64,
    pub height: f64,
    pub opacity: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LayoutEditorSession {
    pub game_id: String,
    pub game_name: String,
    pub layout: LayoutEditorLayout,
    pub accent: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LayoutEditorResult {
    pub game_id: String,
    pub layout: Option<LayoutEditorLayout>,
}

fn validate_layout(layout: &LayoutEditorLayout) -> Result<(), String> {
    match layout.corner.as_str() {
        "tl" | "tr" | "bl" | "br" => {}
        _ => return Err("invalid corner".into()),
    }
    if !(layout.width.is_finite() && layout.width > 0.0) {
        return Err("invalid width".into());
    }
    if !(layout.height.is_finite() && layout.height > 0.0) {
        return Err("invalid height".into());
    }
    if !(layout.opacity.is_finite() && (0.0..=1.0).contains(&layout.opacity)) {
        return Err("invalid opacity".into());
    }
    match (layout.x, layout.y) {
        (None, None) => {}
        (Some(x), Some(y)) if x.is_finite() && y.is_finite() && x >= 0.0 && y >= 0.0 => {}
        _ => return Err("invalid position".into()),
    }
    Ok(())
}

fn cover_current_monitor(app: &AppHandle, window: &tauri::WebviewWindow) -> Result<(), String> {
    let monitor = app
        .get_webview_window("main")
        .and_then(|m| m.current_monitor().ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten())
        .ok_or_else(|| "no monitor".to_string())?;
    let pos = monitor.position();
    let size = monitor.size();
    window
        .set_position(PhysicalPosition::new(pos.x, pos.y))
        .map_err(|e| e.to_string())?;
    window
        .set_size(PhysicalSize::new(size.width, size.height))
        .map_err(|e| e.to_string())?;
    window
        .set_position(PhysicalPosition::new(pos.x, pos.y))
        .map_err(|e| e.to_string())?;
    Ok(())
}

fn restore_main(app: &AppHandle) {
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.show();
        let _ = main.set_focus();
        let _ = main.unminimize();
    }
}

fn emit_result(app: &AppHandle, result: LayoutEditorResult) {
    let _ = app.emit_to(
        EventTarget::webview_window("main"),
        LAYOUT_EDITOR_FINISHED_EVENT,
        &result,
    );
}

fn teardown(app: &AppHandle, layout: Option<LayoutEditorLayout>) {
    let was_active = ACTIVE.swap(false, Ordering::SeqCst);
    let game_id = SESSION
        .lock()
        .ok()
        .and_then(|mut g| g.take())
        .map(|s| s.game_id)
        .unwrap_or_default();
    if let Some(window) = app.get_webview_window(LAYOUT_EDITOR_LABEL) {
        let _ = window.hide();
        let _ = window.close();
    }
    restore_main(app);
    if was_active && !game_id.is_empty() {
        emit_result(
            app,
            LayoutEditorResult {
                game_id,
                layout,
            },
        );
    }
}

fn ensure_window(app: &AppHandle) -> Result<tauri::WebviewWindow, String> {
    if let Some(w) = app.get_webview_window(LAYOUT_EDITOR_LABEL) {
        return Ok(w);
    }

    let _guard = CREATE_LOCK
        .lock()
        .map_err(|_| "layout editor lock poisoned".to_string())?;
    if let Some(w) = app.get_webview_window(LAYOUT_EDITOR_LABEL) {
        return Ok(w);
    }

    let builder = overlay_window_builder(app, LAYOUT_EDITOR_LABEL, "layout-editor", "Mini player layout", (1280.0, 720.0))
        .focused(true)
        .window_classname(OBS_COMPAT_WINDOW_CLASSNAME);
    let window = build_app_window(app, builder)?;
    let app_handle = app.clone();
    window.on_window_event(move |event| {
        // finish() clears ACTIVE before close; this only runs for an unexpected destroy.
        if matches!(event, WindowEvent::Destroyed) && ACTIVE.load(Ordering::SeqCst) {
            teardown(&app_handle, None);
        }
    });
    Ok(window)
}

#[tauri::command]
pub async fn open_layout_editor(
    app: AppHandle,
    session: LayoutEditorSession,
) -> Result<(), String> {
    validate_layout(&session.layout)?;
    if session.game_id.trim().is_empty() || session.game_name.trim().is_empty() {
        return Err("missing game".into());
    }

    {
        let mut guard = SESSION
            .lock()
            .map_err(|_| "layout editor session lock poisoned".to_string())?;
        *guard = Some(session);
    }

    let window = ensure_window(&app)?;
    if let Err(e) = cover_current_monitor(&app, &window) {
        let _ = SESSION.lock().map(|mut g| g.take());
        return Err(e);
    }

    if let Some(main) = app.get_webview_window("main") {
        let _ = main.hide();
    }
    if let Some(island) = app.get_webview_window(crate::commands::island_overlay::ISLAND_LABEL) {
        let _ = island.hide();
    }

    ACTIVE.store(true, Ordering::SeqCst);
    if let Err(e) = window.show().map_err(|e| e.to_string()) {
        ACTIVE.store(false, Ordering::SeqCst);
        let _ = SESSION.lock().map(|mut g| g.take());
        restore_main(&app);
        return Err(e);
    }
    let _ = window.set_focus();
    Ok(())
}

#[tauri::command]
pub fn layout_editor_active() -> bool {
    ACTIVE.load(Ordering::SeqCst)
}

#[tauri::command]
pub fn layout_editor_session() -> Result<LayoutEditorSession, String> {
    SESSION
        .lock()
        .map_err(|_| "layout editor session lock poisoned".to_string())?
        .clone()
        .ok_or_else(|| "no layout editor session".into())
}

#[tauri::command]
pub async fn layout_editor_finish(
    app: AppHandle,
    layout: Option<LayoutEditorLayout>,
) -> Result<(), String> {
    if let Some(ref layout) = layout {
        validate_layout(layout)?;
    }
    if !ACTIVE.load(Ordering::SeqCst) {
        return Ok(());
    }
    teardown(&app, layout);
    Ok(())
}
