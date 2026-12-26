//! The Windows media session (volume flyout, media keys, apps that read "now playing").
//!
//! Chromium registers its own session from the WebView2 process, so Windows names it
//! "msedgewebview2.exe". Every webview turns that off (`HardwareMediaKeyHandling` in
//! `hardware_acceleration.rs`) and this one is registered on the main window instead, which
//! carries RuForge's AppUserModelID and so resolves to the Start menu shortcut's name and icon.
//! The players report through `media_controls_sync`, the Explorer through `explorer`.
//!
//! Linux serves the same reports as an MPRIS player on the session bus (`mpris`), which is what
//! media keys, GNOME/KDE widgets and `playerctl` talk to.

#![cfg(any(windows, target_os = "linux"))]

pub mod explorer;
#[cfg(target_os = "linux")]
mod mpris;
#[cfg(windows)]
mod smtc;
mod turns;

use std::sync::mpsc::Sender;
use std::sync::{Arc, Mutex, OnceLock};

use serde::{Deserialize, Serialize};
use tauri::path::SafePathBuf;
use tauri::{AppHandle, Emitter, EventTarget, Manager, Webview};

use crate::cover_bars::Wanted;
use crate::cover_thumbs::{self, Lookup};

#[cfg(target_os = "linux")]
use mpris::spawn;
#[cfg(windows)]
use smtc::spawn;

pub const MEDIA_CONTROL_EVENT: &str = "ruforge:media-control";

/// Windows that play media themselves: main, the video mini and the music mini.
const PLAYER_LABELS: &[&str] = &["main", "mini", "music-mini"];

const COVER_EXTENSIONS: &[&str] = &["jpg", "jpeg", "png", "webp", "bmp", "gif"];

#[derive(Debug, Clone, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NowPlaying {
    pub title: String,
    pub artist: String,
    pub cover_path: Option<String>,
    /// Only the Explorer bridge sets this, after checking the host.
    #[serde(skip)]
    pub cover_url: Option<String>,
    pub playing: bool,
    /// Muted or at zero volume.
    #[serde(default)]
    pub muted: bool,
    pub position: f64,
    pub duration: f64,
    pub can_prev: bool,
    pub can_next: bool,
}

impl NowPlaying {
    fn audible(&self) -> bool {
        self.playing && !self.muted
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum MediaControlAction {
    Play,
    Pause,
    Stop,
    Prev,
    Next,
    Seek { seconds: f64 },
}

struct Update {
    label: String,
    state: Option<NowPlaying>,
}

static WORKER: OnceLock<Mutex<Sender<Update>>> = OnceLock::new();

/// One session for the whole app; the window that last reported playback owns it, and button
/// presses go back to that window only.
#[tauri::command]
pub fn media_controls_sync(
    app: AppHandle,
    // Not `WebviewWindow`: main stops being one as soon as it has a child webview.
    webview: Webview,
    state: Option<NowPlaying>,
) -> Result<(), String> {
    let label = webview.label().to_string();
    if !PLAYER_LABELS.contains(&label.as_str()) {
        return Err("not a player window".into());
    }
    let state = state.map(|mut s| {
        s.cover_path = s.cover_path.filter(|p| is_allowed_cover(&app, p));
        s
    });
    let mut last = LAST.lock().unwrap_or_else(|e| e.into_inner());
    *last = state.clone().map(|s| (label.clone(), s));
    let state = state.map(|mut s| {
        s.cover_path = s.cover_path.take().and_then(|p| unbarred_cover(&app, &label, p));
        s
    });
    let audible = state.as_ref().is_some_and(NowPlaying::audible);
    submit(&app, label, state, audible)
}

/// The latest report, with its original cover path, so a finished crop only lands on the same track.
static LAST: Mutex<Option<(String, NowPlaying)>> = Mutex::new(None);

/// The cover file the shell may show now. An unchecked cover is left out, so bars never flash, and
/// the report is sent again once the check is done off the main thread.
fn unbarred_cover(app: &AppHandle, label: &str, path: String) -> Option<String> {
    let Some(dir) = cover_thumbs::thumb_dir(app).filter(|_| cover_thumbs::is_thumbable_ext(&path)) else {
        return Some(path);
    };
    // Canonical like the asset protocol, so both share one cached copy.
    let Ok(src) = std::fs::canonicalize(&path).map(|p| p.to_string_lossy().into_owned()) else {
        return Some(path);
    };
    match cover_thumbs::lookup(&dir, &src, Wanted::Full) {
        Lookup::Ready(copy) => Some(copy.to_string_lossy().into_owned()),
        Lookup::Skip => Some(path),
        Lookup::Missing(stem) => {
            let (app, label) = (app.clone(), label.to_string());
            tauri::async_runtime::spawn(async move {
                let copy = cover_thumbs::ensure(dir, src, stem).await;
                let last = LAST.lock().unwrap_or_else(|e| e.into_inner());
                let Some((owner, state)) = last.as_ref() else { return };
                if *owner != label || state.cover_path.as_ref() != Some(&path) {
                    return;
                }
                let mut state = state.clone();
                state.cover_path = Some(copy.map_or(path, |c| c.to_string_lossy().into_owned()));
                let audible = state.audible();
                if let Err(e) = submit(&app, label, Some(state), audible) {
                    log::warn!("[media-controls] {e}");
                }
            });
            None
        }
    }
}

static AUDIBLE: Mutex<Vec<String>> = Mutex::new(Vec::new());

/// Whether any player or Explorer page can be heard. Unreadable counts as audible.
pub(crate) fn any_audible() -> bool {
    AUDIBLE.lock().map(|a| !a.is_empty()).unwrap_or(true)
}

fn take_turn(label: &str, audible: bool) -> Vec<String> {
    AUDIBLE
        .lock()
        .map(|mut a| turns::start_turn(&mut a, label, audible, explorer::is_explorer_label))
        .unwrap_or_default()
}

fn submit(app: &AppHandle, label: String, state: Option<NowPlaying>, audible: bool) -> Result<(), String> {
    for other in take_turn(&label, audible) {
        send_to(app, other, MediaControlAction::Pause);
    }
    let sender = WORKER
        .get_or_init(|| Mutex::new(spawn(app.clone())))
        .lock()
        .map_err(|_| "media controls lock poisoned")?;
    sender
        .send(Update { label, state })
        .map_err(|_| "media controls stopped".into())
}

/// The label of the window that owns the session, shared with the platform's button callbacks.
type Owner = Arc<Mutex<Option<String>>>;

/// Sends a button press to the owning window only.
fn send_action(app: &AppHandle, owner: &Owner, action: MediaControlAction) {
    let label = owner.lock().ok().and_then(|o| o.clone());
    if let Some(label) = label {
        send_to(app, label, action);
    }
}

fn send_to(app: &AppHandle, label: String, action: MediaControlAction) {
    if !explorer::dispatch(app, &label, &action) {
        let _ = app.emit_to(EventTarget::webview_window(label), MEDIA_CONTROL_EVENT, action);
    }
}

/// A paused report from a non-owner must not steal the session from a window that is playing.
fn takes_over(owner: Option<&str>, label: &str, playing: bool, owner_playing: bool) -> bool {
    playing || owner.is_none_or(|o| o == label) || !owner_playing
}

/// Drops the session when a window that may own it dies. Owner-checked in the worker, so any
/// label is safe; nothing is started if no session was ever created.
pub fn window_destroyed(label: &str) {
    if !PLAYER_LABELS.contains(&label) && !explorer::is_explorer_label(label) {
        return;
    }
    take_turn(label, false);
    if let Ok(mut last) = LAST.lock() {
        last.take_if(|(owner, _)| owner == label);
    }
    if let Some(sender) = WORKER.get().and_then(|w| w.lock().ok()) {
        let _ = sender.send(Update { label: label.to_string(), state: None });
    }
}

/// Only an image the asset protocol would already serve to the page reaches the shell.
fn is_allowed_cover(app: &AppHandle, path: &str) -> bool {
    let has_image_ext = std::path::Path::new(path)
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| COVER_EXTENSIONS.iter().any(|x| x.eq_ignore_ascii_case(e)));
    has_image_ext
        && SafePathBuf::new(path.into()).is_ok()
        && app.asset_protocol_scope().is_allowed(path)
        && std::path::Path::new(path).is_file()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn now_playing_reads_camel_case() {
        let s: NowPlaying = serde_json::from_str(
            r#"{"title":"t","artist":"a","coverPath":null,"playing":true,"position":1.5,"duration":10,"canPrev":false,"canNext":true}"#,
        )
        .unwrap();
        assert!(s.playing && s.can_next && !s.can_prev);
    }

    #[test]
    fn paused_non_owner_cannot_steal_from_playing_owner() {
        assert!(!takes_over(Some("explorer-view"), "main", false, true));
        assert!(takes_over(Some("explorer-view"), "main", true, true));
        assert!(takes_over(Some("explorer-view"), "main", false, false));
        assert!(takes_over(Some("main"), "main", false, true));
        assert!(takes_over(None, "main", false, false));
    }

    #[test]
    fn seek_action_is_tagged() {
        let json = serde_json::to_string(&MediaControlAction::Seek { seconds: 2.0 }).unwrap();
        assert_eq!(json, r#"{"type":"seek","seconds":2.0}"#);
    }
}
