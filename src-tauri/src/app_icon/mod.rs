pub mod candidate;

use tauri::image::Image;
use tauri::{AppHandle, Manager, Theme};

pub const TRAY_ID: &str = "ruforge-tray";

/// GTK on X11 silently drops a window icon larger than this and the taskbar falls back to a
/// generic one.
const WINDOW_ICON_MAX: u32 = 256;

/// The OS theme as the main window sees it; dark when it cannot tell.
pub fn os_theme(app: &AppHandle) -> Theme {
    app.get_webview_window("main")
        .and_then(|w| w.theme().ok())
        .unwrap_or(Theme::Dark)
}

pub fn brand_icon(app: &AppHandle) -> Option<Image<'static>> {
    brand_icon_for(app, os_theme(app))
}

/// Window, taskbar and tray icon. Debug builds wear the dev variant so the dev app never
/// passes for the installed release on the taskbar, unless Settings > Debugging swaps in the
/// candidate icon under trial, which follows the OS theme.
fn brand_icon_for(app: &AppHandle, theme: Theme) -> Option<Image<'static>> {
    if let Some(icon) = candidate::window_icon(theme) {
        return Some(icon);
    }
    #[cfg(debug_assertions)]
    {
        let _ = app;
        Some(dev_icon())
    }
    #[cfg(not(debug_assertions))]
    {
        app.default_window_icon().map(|i| i.clone().to_owned())
    }
}

/// Like the release default window icon, this is the ico's first entry: the 32 px dev render.
#[cfg(debug_assertions)]
fn dev_icon() -> Image<'static> {
    tauri::include_image!("icons/dev/icon.ico")
}

/// Undecorated windows need the HWND icon set or the Windows shell can keep a stale
/// AppUserModelID icon; GTK uses it for the taskbar and switcher. Runs again on ThemeChanged
/// and when the candidate icon toggle flips.
pub fn apply_brand_icons(app: &AppHandle, theme: Theme) {
    let Some(icon) = brand_icon_for(app, theme) else {
        return;
    };
    // `windows()`, not `webview_windows()`: once the Explorer webview joins main, main stops
    // counting as a webview window and would keep its old icon.
    for (label, window) in app.windows() {
        if let Err(e) = window.set_icon(icon.clone()) {
            if crate::debug_log::is_category_enabled("core.platform") {
                eprintln!("[ruforge] set_icon({label}): {e}");
            }
        }
    }
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        let _ = tray.set_icon(Some(icon));
    }
}
