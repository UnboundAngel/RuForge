//! `ruforge --import <file|->`: open a playlist file in the Music import review from a terminal.
//!
//! Two processes. `front` runs in the terminal before Tauri starts: it reads and checks the playlist,
//! stages it, starts `ruforge.exe --import-staged <file>` and exits with a code and a `Hint:` line. That
//! second process is either the app itself (RuForge was closed) or a short-lived second instance that
//! the single-instance plugin forwards to the open app. Either way this module takes the staged file,
//! keeps its text here and pings the main window, which pulls it with `take_pending_playlist_import`.
//! The text never rides in the event, so the Explorer webview can't read it.

mod args;
mod front;
mod path_command;
mod report;
mod staging;
// The PATH commands are Windows only; the harness still tests these text edits on any OS.
#[cfg_attr(not(windows), allow(dead_code))]
mod user_path;
mod validate;
#[cfg(windows)]
mod windows_io;

use std::sync::Mutex;

use tauri::{AppHandle, Emitter, EventTarget, Manager, Webview};

pub use front::run_terminal_command;

const PENDING_EVENT: &str = "ruforge:playlist-import-pending";

#[derive(Default)]
pub struct PendingPlaylistImport(Mutex<Option<String>>);

/// Takes a staged playlist named in `argv` (the app's own launch argv or one a second instance forwarded).
pub fn accept_from_args<I, S>(app: &AppHandle, args: I)
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    let Some(path) = args::staged_path_from_args(args) else { return };
    let text = match staging::take_staged(&path) {
        Ok(text) => text,
        Err(e) => {
            crate::rf_log!("music.playlist-import", log::Level::Warn, "terminal import ignored: {e}");
            return;
        }
    };
    if let Some(state) = app.try_state::<PendingPlaylistImport>() {
        if let Ok(mut slot) = state.0.lock() {
            // A newer terminal import replaces one the window hasn't picked up yet.
            *slot = Some(text);
        }
    }
    crate::focus_protocol::request_show_main(app);
    let _ = app.emit_to(EventTarget::webview_window("main"), PENDING_EVENT, ());
}

#[tauri::command]
pub fn take_pending_playlist_import(
    webview: Webview,
    state: tauri::State<'_, PendingPlaylistImport>,
) -> Result<Option<String>, String> {
    crate::webview_trust::require_main(webview.label(), "playlist import")?;
    Ok(state.0.lock().map_err(|e| e.to_string())?.take())
}
