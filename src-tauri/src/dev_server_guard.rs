//! Debug builds load the frontend from the Vite dev server. Opened without it (a stale launcher or
//! `ruforge://` handler, or the binary run by hand after `tauri dev` quit), the main window shows the
//! webview's own connection error, which on Linux sits in a transparent window over the desktop.
//! This catches that before any startup work and explains how to start the app properly.

use std::net::{TcpStream, ToSocketAddrs};
use std::time::Duration;

use tauri::Manager;
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};

#[cfg(windows)]
const DEV_COMMAND: &str = "npm run dev:app";
#[cfg(not(windows))]
const DEV_COMMAND: &str = "npm run dev:app:linux";

fn reachable(url: &tauri::Url) -> bool {
    let (Some(host), Some(port)) = (url.host_str(), url.port_or_known_default()) else {
        return true;
    };
    let Ok(addrs) = (host, port).to_socket_addrs() else {
        return true;
    };
    addrs
        .into_iter()
        .any(|addr| TcpStream::connect_timeout(&addr, Duration::from_millis(300)).is_ok())
}

/// True when the app should stop starting: a debug build whose dev server is not answering.
pub(crate) fn dev_server_missing(app: &tauri::App) -> bool {
    if !cfg!(debug_assertions) {
        return false;
    }
    let Some(url) = app.config().build.dev_url.clone() else {
        return false;
    };
    if reachable(&url) {
        return false;
    }
    eprintln!(
        "Hint: RuForge Dev found no dev server at {url}; start the app with `{DEV_COMMAND}` from the repo instead of running the debug binary alone."
    );
    for window in app.webview_windows().values() {
        let _ = window.hide();
    }
    let handle = app.handle().clone();
    app.dialog()
        .message(format!(
            "RuForge Dev loads its screens from the dev server at {url}, and nothing is answering there.\n\nStart it from the repo with {DEV_COMMAND}, which opens RuForge Dev for you."
        ))
        .title("RuForge Dev can't start")
        .kind(MessageDialogKind::Warning)
        .show(move |_| handle.exit(1));
    true
}
