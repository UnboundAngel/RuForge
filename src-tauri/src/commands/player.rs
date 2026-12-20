use tauri::{AppHandle, Manager};

use crate::app_window::build_app_window;
use crate::window_classname::OBS_COMPAT_WINDOW_CLASSNAME;

/// GTK shows this icon in the window switcher; macOS ignores it and uses the bundle icon.
fn apply_window_icon(app: &AppHandle, window: &tauri::WebviewWindow) {
    if let Some(icon) = crate::app_icon::brand_icon(app) {
        let _ = window.set_icon(icon);
    }
}

/// Without a compositing manager a transparent X11 window paints black, so the mini windows
/// fall back to an opaque one there.
fn mini_transparent(app: &AppHandle) -> bool {
    #[cfg(target_os = "linux")]
    {
        crate::island_support::screen_composited(app)
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = app;
        true
    }
}

/// Current navigation URL of the embedded explorer webview (for main-window UI).
#[tauri::command]
pub fn get_embedded_explorer_webview_url(app: AppHandle) -> Result<String, String> {
    #[cfg(target_os = "linux")]
    let label = "explorer-surface";
    #[cfg(not(target_os = "linux"))]
    let label = "explorer-view";

    let webview = app
        .get_webview(label)
        .ok_or_else(|| "Explorer webview is not active.".to_string())?;
    webview
        .url()
        .map(|u| u.to_string())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn eval_in_webview(app: AppHandle, label: String, script: String) -> Result<(), String> {
    let webview = app
        .get_webview(&label)
        .ok_or_else(|| format!("Webview '{label}' is not active."))?;
    webview.eval(&script).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn open_mini_player(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("mini") {
        window.set_focus().map_err(|e| e.to_string())?;
        return Ok(());
    }

    let mini_builder =
        tauri::WebviewWindowBuilder::new(&app, "mini", tauri::WebviewUrl::App("index.html".into()))
            .title("RuForge Mini")
            .inner_size(480.0, 320.0)
            .min_inner_size(242.0, 70.0)
            .resizable(true)
            .decorations(false)
            .transparent(mini_transparent(&app))
            .shadow(false)
            .window_classname(OBS_COMPAT_WINDOW_CLASSNAME);
    let window = build_app_window(&app, mini_builder)?;
    apply_window_icon(&app, &window);
    Ok(())
}

#[tauri::command]
pub async fn open_music_mini_player(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("music-mini") {
        window.set_focus().map_err(|e| e.to_string())?;
        return Ok(());
    }

    let builder = tauri::WebviewWindowBuilder::new(
        &app,
        "music-mini",
        tauri::WebviewUrl::App("index.html".into()),
    )
    .title("RuForge Music")
    .inner_size(400.0, 515.0)
    .min_inner_size(400.0, 515.0)
    .max_inner_size(400.0, 515.0)
    .resizable(false)
    .decorations(false)
    .transparent(mini_transparent(&app))
    .shadow(false)
    .window_classname(OBS_COMPAT_WINDOW_CLASSNAME);
    let window = build_app_window(&app, builder)?;
    apply_window_icon(&app, &window);
    Ok(())
}
