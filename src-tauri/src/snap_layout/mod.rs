//! Native hit box over the title bar maximize button, so hovering it opens the Windows 11 snap
//! layout flyout. Replaces tauri-plugin-snap-layout: its commands take a `WebviewWindow`, which
//! Tauri refuses once the main window holds a second webview (Explorer, Music Explore, the
//! overlays), so the box froze wherever it last was and the flyout opened mid title bar.

#[cfg(windows)]
mod hit_box;

use tauri::Webview;

/// Larger than any title bar button at any scale; a bigger box would swallow drags and clicks.
const MAX_SIDE_PX: i32 = 512;

fn require_main(webview: &Webview) -> Result<(), String> {
    crate::webview_trust::require_main(webview.label(), "snap layout")
}

/// Moves (or creates) the hit box to the button's rect in physical client pixels.
#[tauri::command]
pub fn snap_bounds_update(
    webview: Webview,
    x: i32,
    y: i32,
    width: i32,
    height: i32,
) -> Result<(), String> {
    require_main(&webview)?;
    if width <= 0 || height <= 0 || width > MAX_SIDE_PX || height > MAX_SIDE_PX {
        return Err(format!("snap layout refused bounds {width}x{height}"));
    }
    #[cfg(windows)]
    {
        let parent = webview.window().hwnd().map_err(|e| e.to_string())?.0 as isize;
        let app = tauri::Manager::app_handle(&webview).clone();
        let rect = hit_box::Rect { x, y, width, height };
        webview
            .run_on_main_thread(move || hit_box::place(parent, rect, app))
            .map_err(|e| e.to_string())?;
    }
    #[cfg(not(windows))]
    let _ = (x, y);
    Ok(())
}

/// Removes the hit box, e.g. while auto-hide folds the title bar away.
#[tauri::command]
pub fn snap_bounds_detach(webview: Webview) -> Result<(), String> {
    require_main(&webview)?;
    #[cfg(windows)]
    webview
        .run_on_main_thread(hit_box::remove)
        .map_err(|e| e.to_string())?;
    Ok(())
}
