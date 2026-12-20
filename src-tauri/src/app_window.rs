//! Every extra webview window RuForge opens is built here. WebView2 refuses a webview whose browser
//! args differ from the rest of the process, so each one has to start with the shared args.

use tauri::{Manager, Runtime, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

use crate::hardware_acceleration::HardwareAccelerationDisk;

/// Base for frameless, transparent, always-on-top windows that float over other apps (drag card,
/// island, game overlay, Glance popout). Callers add focus, sizing limits and class name.
pub fn overlay_window_builder<'a, R: Runtime, M: Manager<R>>(
    manager: &'a M,
    label: &str,
    page: &str,
    title: &str,
    (width, height): (f64, f64),
) -> WebviewWindowBuilder<'a, R, M> {
    WebviewWindowBuilder::new(manager, label, WebviewUrl::App(format!("index.html?rfWindow={page}").into()))
        .title(title)
        .inner_size(width, height)
        .resizable(false)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .skip_taskbar(true)
        .always_on_top(true)
        .visible(false)
}

/// Click-through for an overlay window. On Linux tao applies it to the GdkWindow and unwraps it,
/// inside a GLib callback that cannot unwind: on a window built hidden and never shown there is
/// no GdkWindow yet, so the whole app aborts. Realizing first creates it without showing anything.
pub fn set_click_through<R: Runtime>(window: &WebviewWindow<R>, ignore: bool) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    if ignore {
        let win = window.clone();
        return window
            .run_on_main_thread(move || {
                let Ok(gtk_win) = win.gtk_window() else {
                    return;
                };
                use gtk::prelude::WidgetExt;
                gtk_win.realize();
                if let Err(e) = win.set_ignore_cursor_events(true) {
                    log::warn!("[window] click-through failed for {}: {e}", win.label());
                }
            })
            .map_err(|e| e.to_string());
    }
    window.set_ignore_cursor_events(ignore).map_err(|e| e.to_string())
}

/// Applies the process-wide browser args and builds the window.
pub fn build_app_window<R: Runtime, M: Manager<R>>(
    manager: &M,
    builder: WebviewWindowBuilder<'_, R, M>,
) -> Result<WebviewWindow<R>, String> {
    let prefs = HardwareAccelerationDisk::load(&manager.config().identifier);
    let builder = match prefs.webview_additional_browser_args() {
        Some(args) => builder.additional_browser_args(&args),
        None => builder,
    };
    builder.build().map_err(|e| e.to_string())
}
