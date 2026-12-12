//! The SystemMediaTransportControls worker. WinRT calls stay on one MTA thread; button presses
//! arrive on Windows' threads and only read the owner label.

use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::{Arc, Mutex};

use tauri::{AppHandle, Emitter, EventTarget, Manager};
use windows::core::{factory, Ref, HSTRING};
use windows::Foundation::{TimeSpan, TypedEventHandler, Uri};
use windows::Media::{
    MediaPlaybackStatus, MediaPlaybackType, PlaybackPositionChangeRequestedEventArgs,
    SystemMediaTransportControls, SystemMediaTransportControlsButton,
    SystemMediaTransportControlsButtonPressedEventArgs,
    SystemMediaTransportControlsTimelineProperties,
};
use windows::Storage::StorageFile;
use windows::Storage::Streams::RandomAccessStreamReference;
use windows::Win32::Foundation::HWND;
use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
use windows::Win32::System::WinRT::ISystemMediaTransportControlsInterop;

use super::{MediaControlAction, NowPlaying, Update, MEDIA_CONTROL_EVENT};

type Owner = Arc<Mutex<Option<String>>>;

struct Session {
    controls: SystemMediaTransportControls,
    shown: Option<NowPlaying>,
}

pub(super) fn spawn(app: AppHandle) -> Sender<Update> {
    let (tx, rx) = mpsc::channel();
    let spawned = std::thread::Builder::new()
        .name("ruforge-media-controls".into())
        .spawn(move || run(app, rx));
    if let Err(e) = spawned {
        log_failure(&e.to_string());
    }
    tx
}

fn run(app: AppHandle, rx: Receiver<Update>) {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }
    let owner: Owner = Arc::default();
    let mut session: Option<Session> = None;
    for update in rx {
        if session.is_none() {
            match create(&app, &owner) {
                Ok(controls) => session = Some(Session { controls, shown: None }),
                Err(e) => {
                    log_failure(&e);
                    continue;
                }
            }
        }
        if let Some(s) = session.as_mut() {
            if let Err(e) = apply(s, &owner, update) {
                log_failure(&e.to_string());
            }
        }
    }
}

fn log_failure(e: &str) {
    crate::rf_log!("core.platform", log::Level::Warn, "media controls: {e}");
}

fn create(app: &AppHandle, owner: &Owner) -> Result<SystemMediaTransportControls, String> {
    let main = app.get_webview_window("main").ok_or("main window missing")?;
    let hwnd = HWND(main.hwnd().map_err(|e| e.to_string())?.0);
    let interop = factory::<SystemMediaTransportControls, ISystemMediaTransportControlsInterop>()
        .map_err(|e| format!("interop factory: {e}"))?;
    let controls: SystemMediaTransportControls =
        unsafe { interop.GetForWindow(hwnd) }.map_err(|e| format!("GetForWindow: {e}"))?;
    listen(&controls, app, owner).map_err(|e| format!("handlers: {e}"))?;
    Ok(controls)
}

fn listen(controls: &SystemMediaTransportControls, app: &AppHandle, owner: &Owner) -> windows::core::Result<()> {
    let (a, o) = (app.clone(), owner.clone());
    controls.ButtonPressed(&TypedEventHandler::<
        SystemMediaTransportControls,
        SystemMediaTransportControlsButtonPressedEventArgs,
    >::new(move |_, args: Ref<'_, SystemMediaTransportControlsButtonPressedEventArgs>| {
        if let Some(action) = button_action(args.ok()?.Button()?) {
            send(&a, &o, action);
        }
        Ok(())
    }))?;
    let (a, o) = (app.clone(), owner.clone());
    controls.PlaybackPositionChangeRequested(&TypedEventHandler::<
        SystemMediaTransportControls,
        PlaybackPositionChangeRequestedEventArgs,
    >::new(move |_, args: Ref<'_, PlaybackPositionChangeRequestedEventArgs>| {
        let ticks = args.ok()?.RequestedPlaybackPosition()?.Duration;
        send(&a, &o, MediaControlAction::Seek { seconds: ticks.max(0) as f64 / TICKS_PER_SECOND });
        Ok(())
    }))?;
    Ok(())
}

fn button_action(button: SystemMediaTransportControlsButton) -> Option<MediaControlAction> {
    match button {
        SystemMediaTransportControlsButton::Play => Some(MediaControlAction::Play),
        SystemMediaTransportControlsButton::Pause => Some(MediaControlAction::Pause),
        SystemMediaTransportControlsButton::Stop => Some(MediaControlAction::Stop),
        SystemMediaTransportControlsButton::Previous => Some(MediaControlAction::Prev),
        SystemMediaTransportControlsButton::Next => Some(MediaControlAction::Next),
        _ => None,
    }
}

fn send(app: &AppHandle, owner: &Owner, action: MediaControlAction) {
    let label = owner.lock().ok().and_then(|o| o.clone());
    if let Some(label) = label {
        if !super::explorer::dispatch(app, &label, &action) {
            let _ = app.emit_to(EventTarget::webview_window(label), MEDIA_CONTROL_EVENT, action);
        }
    }
}

fn apply(s: &mut Session, owner: &Owner, update: Update) -> windows::core::Result<()> {
    let mut current = owner.lock().unwrap_or_else(|e| e.into_inner());
    match update.state {
        Some(state) => {
            let owner_playing = s.shown.as_ref().is_some_and(|p| p.playing);
            if !takes_over(current.as_deref(), &update.label, state.playing, owner_playing) {
                return Ok(());
            }
            *current = Some(update.label);
            drop(current);
            show(s, state)
        }
        // A window that stopped only clears the session if it still owns it.
        None if current.as_deref() == Some(update.label.as_str()) => {
            *current = None;
            drop(current);
            s.shown = None;
            s.controls.DisplayUpdater()?.ClearAll()?;
            s.controls.SetPlaybackStatus(MediaPlaybackStatus::Closed)?;
            s.controls.SetIsEnabled(false)
        }
        None => Ok(()),
    }
}

/// A paused report from a non-owner must not steal the session from a window that is playing.
fn takes_over(owner: Option<&str>, label: &str, playing: bool, owner_playing: bool) -> bool {
    playing || owner.is_none_or(|o| o == label) || !owner_playing
}

#[cfg(test)]
mod tests {
    use super::takes_over;

    #[test]
    fn paused_non_owner_cannot_steal_from_playing_owner() {
        assert!(!takes_over(Some("explorer-view"), "main", false, true));
        assert!(takes_over(Some("explorer-view"), "main", true, true));
        assert!(takes_over(Some("explorer-view"), "main", false, false));
        assert!(takes_over(Some("main"), "main", false, true));
        assert!(takes_over(None, "main", false, false));
    }
}

fn show(s: &mut Session, state: NowPlaying) -> windows::core::Result<()> {
    let c = &s.controls;
    let same_track = s.shown.as_ref().is_some_and(|p| {
        p.title == state.title
            && p.artist == state.artist
            && p.cover_path == state.cover_path
            && p.cover_url == state.cover_url
    });
    if s.shown.is_none() {
        c.SetIsEnabled(true)?;
        c.SetIsPlayEnabled(true)?;
        c.SetIsPauseEnabled(true)?;
        c.SetIsStopEnabled(true)?;
    }
    c.SetIsPreviousEnabled(state.can_prev)?;
    c.SetIsNextEnabled(state.can_next)?;
    c.SetPlaybackStatus(if state.playing {
        MediaPlaybackStatus::Playing
    } else {
        MediaPlaybackStatus::Paused
    })?;
    if !same_track {
        write_display(c, &state)?;
    }
    write_timeline(c, &state)?;
    s.shown = Some(state);
    Ok(())
}

fn write_display(c: &SystemMediaTransportControls, state: &NowPlaying) -> windows::core::Result<()> {
    let display = c.DisplayUpdater()?;
    display.ClearAll()?;
    display.SetType(MediaPlaybackType::Music)?;
    let music = display.MusicProperties()?;
    music.SetTitle(&HSTRING::from(state.title.as_str()))?;
    music.SetArtist(&HSTRING::from(state.artist.as_str()))?;
    // A cover Windows cannot open still leaves the title and artist showing.
    if let Some(thumb) = cover_stream(state) {
        display.SetThumbnail(&thumb)?;
    }
    display.Update()
}

fn cover_stream(state: &NowPlaying) -> Option<RandomAccessStreamReference> {
    if let Some(url) = state.cover_url.as_deref() {
        let uri = Uri::CreateUri(&HSTRING::from(url)).ok()?;
        return RandomAccessStreamReference::CreateFromUri(&uri).ok();
    }
    let path = state.cover_path.as_deref()?;
    let file = StorageFile::GetFileFromPathAsync(&HSTRING::from(path.replace('/', "\\"))).ok()?.get().ok()?;
    RandomAccessStreamReference::CreateFromFile(&file).ok()
}

const TICKS_PER_SECOND: f64 = 10_000_000.0;

fn span(seconds: f64) -> TimeSpan {
    TimeSpan { Duration: (seconds.max(0.0) * TICKS_PER_SECOND) as i64 }
}

fn write_timeline(c: &SystemMediaTransportControls, state: &NowPlaying) -> windows::core::Result<()> {
    let duration = if state.duration.is_finite() { state.duration.max(0.0) } else { 0.0 };
    let timeline = SystemMediaTransportControlsTimelineProperties::new()?;
    timeline.SetStartTime(span(0.0))?;
    timeline.SetMinSeekTime(span(0.0))?;
    timeline.SetEndTime(span(duration))?;
    timeline.SetMaxSeekTime(span(duration))?;
    timeline.SetPosition(span(state.position.clamp(0.0, duration)))?;
    c.UpdateTimelineProperties(&timeline)
}
