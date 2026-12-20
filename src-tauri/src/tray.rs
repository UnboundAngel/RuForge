use tauri::menu::{Menu, MenuEvent, MenuItem, Submenu};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Manager};

use crate::debug_log::is_category_enabled;
use crate::focus_protocol;

/// Prints one line to **stderr** (visible in `tauri dev` / terminal). Used from the main webview
/// so tray debugging does not rely on the browser console.
#[tauri::command]
pub fn tray_front_debug(line: String) {
    if is_category_enabled("app.tray-debug") || is_category_enabled("core.tray") {
        eprintln!("[ruforge-tray] {line}");
    }
}

fn tray_log(line: impl AsRef<str>) {
    if is_category_enabled("core.tray") {
        eprintln!("[ruforge-tray] {}", line.as_ref());
    }
}

fn request_show_main_from_tray(app: &AppHandle) {
    focus_protocol::request_show_main(app);
}

pub fn setup_tray(app: &tauri::App) -> Result<(), tauri::Error> {
    let quit_i = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let show_i = MenuItem::with_id(app, "show", "Show", true, None::<&str>)?;
    let show_menu_id = show_i.id().clone();

    let reload_i = MenuItem::with_id(app, "reload", "Reload Interface", true, None::<&str>)?;
    let toggle_gpu_i = MenuItem::with_id(
        app,
        "toggle_gpu",
        "Toggle GPU Acceleration & Restart",
        true,
        None::<&str>,
    )?;
    let reset_i = MenuItem::with_id(
        app,
        "reset_data",
        "Reset App Data & Restart",
        true,
        None::<&str>,
    )?;

    let troubleshooting_m = Submenu::with_items(
        app,
        "Troubleshooting",
        true,
        &[&reload_i, &toggle_gpu_i, &reset_i],
    )?;

    let menu = Menu::with_items(app, &[&show_i, &troubleshooting_m, &quit_i])?;

    let mut tray_builder = TrayIconBuilder::with_id(crate::app_icon::TRAY_ID).menu(&menu).on_menu_event(
        move |app: &AppHandle, event: MenuEvent| {
            if event.id == show_menu_id {
                tray_log(format!(
                    "Rust: Show menu item matched, raising main window via focus protocol helper"
                ));
                request_show_main_from_tray(app);
                return;
            }
            match event.id.as_ref() {
                "quit" => {
                    app.exit(0);
                }
                "reload" => {
                    if let Some(window) = app.get_webview_window("main") {
                        let _ = window.eval("location.reload()");
                    }
                }
                "toggle_gpu" => {
                    app.exit(0);
                }
                "reset_data" => {
                    if let Some(window) = app.get_webview_window("main") {
                        let _ = window.eval("localStorage.clear(); location.reload();");
                    }
                    app.exit(0);
                }
                _ => {}
            }
        },
    );

    if let Some(icon) = crate::app_icon::brand_icon(app.handle()) {
        tray_builder = tray_builder.icon(icon);
    }

    // Menu items only: libayatana-appindicator emits no click events, so the menu is the whole
    // tray surface on Linux (Show, Troubleshooting, Quit), the same set Windows offers.
    #[cfg(target_os = "linux")]
    {
        // tray-icon dlopens the appindicator library and panics when it is not installed. A
        // missing tray must not stop the app from starting.
        let built = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| tray_builder.build(app)));
        match built {
            Ok(Ok(_)) => {}
            Ok(Err(e)) => log::warn!("[ruforge-tray] tray build failed: {e}"),
            Err(_) => log::warn!("[ruforge-tray] tray build panicked (appindicator library missing?)"),
        }
        Ok(())
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _tray = tray_builder.build(app)?;
        Ok(())
    }
}
