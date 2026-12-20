//! Loopback file server for `<audio>` and `<video>` on Linux. WebKitGTK's GStreamer pipeline will
//! not play from a custom URI scheme: every media element on `asset://` fails with
//! MEDIA_ERR_SRC_NOT_SUPPORTED even though `fetch` on the same URL gets correct 206 answers. Media
//! elements read from here instead; other platforms never start it and keep the `asset` scheme.

#[cfg(target_os = "linux")]
mod server;

use serde::Serialize;

#[derive(Clone, Serialize)]
pub struct MediaServerInfo {
    pub port: u16,
    pub token: String,
}

#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
/// Managed state so the webviews can ask which port and token this session got.
pub struct MediaServer(pub MediaServerInfo);

#[cfg(target_os = "linux")]
pub fn start(app: &tauri::AppHandle) {
    use tauri::Manager;
    match server::spawn(app) {
        Ok(info) => {
            app.manage(MediaServer(info));
        }
        Err(e) => log::warn!("[media-server] not started: {e}"),
    }
}

/// `None` where the `asset` scheme plays media fine (everything but Linux).
#[tauri::command]
pub fn media_server_info(app: tauri::AppHandle, webview: tauri::Webview) -> Option<MediaServerInfo> {
    use tauri::Manager;
    // The token is the only credential the loopback server has, so it goes to RuForge's own pages
    // only. The calling webview, not its window: a remote child webview shares the main window.
    if !crate::asset_protocol::is_trusted_app_webview(&app, webview.label()) {
        return None;
    }
    app.try_state::<MediaServer>().map(|s| s.0.clone())
}
