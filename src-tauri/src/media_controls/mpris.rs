//! The MPRIS player (`org.mpris.MediaPlayer2.ruforge`) behind media keys, GNOME and KDE media
//! widgets and `playerctl`. Written on zbus directly instead of souvlaki: its Position is frozen
//! at the last report and CanGoNext/CanGoPrevious are always true, and it panics its thread
//! when there is no session bus.
//!
//! Everything async stays on the worker thread; bus method calls arrive on zbus' own executor
//! and only read the owner label, like the SMTC buttons.

use std::collections::HashMap;
use std::sync::mpsc::{self, Receiver, Sender};
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager};
use zbus::object_server::{InterfaceRef, SignalEmitter};
use zbus::zvariant::{ObjectPath, Value};
use zbus::{connection, interface};

use super::{send_action, takes_over, MediaControlAction, NowPlaying, Owner, Update};

const BUS_NAME: &str = "org.mpris.MediaPlayer2.ruforge";
const OBJECT_PATH: &str = "/org/mpris/MediaPlayer2";
const NO_TRACK: &str = "/org/mpris/MediaPlayer2/TrackList/NoTrack";
/// A report this far from where the bus clock expects the position is a seek, not drift.
const SEEKED_THRESHOLD_US: i64 = 1_500_000;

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

fn log_failure(e: &str) {
    crate::rf_log!("core.platform", log::Level::Warn, "media controls: {e}");
}

fn run(app: AppHandle, rx: Receiver<Update>) {
    let owner: Owner = Owner::default();
    let mut service: Option<Service> = None;
    let mut gave_up = false;
    for update in rx {
        if gave_up {
            continue;
        }
        if service.is_none() {
            match tauri::async_runtime::block_on(Service::create(&app, &owner)) {
                Ok(s) => service = Some(s),
                Err(e) => {
                    // Headless sessions and a second instance holding the name end up here;
                    // the app works without the media widgets.
                    log_failure(&e);
                    gave_up = true;
                    continue;
                }
            }
        }
        if let Some(s) = service.as_mut() {
            if let Err(e) = tauri::async_runtime::block_on(s.apply(&owner, update)) {
                log_failure(&e.to_string());
            }
        }
    }
}

/// zbus would try the address and fail slowly or noisily; check the usual places first.
fn session_bus_present() -> bool {
    std::env::var_os("DBUS_SESSION_BUS_ADDRESS").is_some_and(|v| !v.is_empty())
        || std::env::var_os("XDG_RUNTIME_DIR")
            .is_some_and(|dir| std::path::Path::new(&dir).join("bus").exists())
}

struct Service {
    conn: zbus::Connection,
    shown: Option<NowPlaying>,
    serial: u64,
}

impl Service {
    async fn create(app: &AppHandle, owner: &Owner) -> Result<Self, String> {
        if !session_bus_present() {
            return Err("no session bus".into());
        }
        let path = ObjectPath::try_from(OBJECT_PATH).map_err(|e| e.to_string())?;
        let root = Root { app: app.clone() };
        let player = Player::new(app.clone(), owner.clone());
        let conn = connection::Builder::session()
            .and_then(|b| b.serve_at(&path, root))
            .and_then(|b| b.serve_at(&path, player))
            .and_then(|b| b.name(BUS_NAME))
            .map_err(|e| format!("session bus: {e}"))?
            .build()
            .await
            .map_err(|e| format!("session bus: {e}"))?;
        Ok(Self { conn, shown: None, serial: 0 })
    }

    async fn player(&self) -> zbus::Result<InterfaceRef<Player>> {
        self.conn.object_server().interface::<_, Player>(OBJECT_PATH).await
    }

    async fn apply(&mut self, owner: &Owner, update: Update) -> zbus::Result<()> {
        let mut current = owner.lock().unwrap_or_else(|e| e.into_inner());
        match update.state {
            Some(state) => {
                let owner_playing = self.shown.as_ref().is_some_and(|p| p.playing);
                if !takes_over(current.as_deref(), &update.label, state.playing, owner_playing) {
                    return Ok(());
                }
                *current = Some(update.label);
                drop(current);
                self.show(state).await
            }
            // A window that stopped only clears the session if it still owns it.
            None if current.as_deref() == Some(update.label.as_str()) => {
                *current = None;
                drop(current);
                self.shown = None;
                self.clear().await
            }
            None => Ok(()),
        }
    }

    async fn show(&mut self, state: NowPlaying) -> zbus::Result<()> {
        let iface = self.player().await?;
        let ctxt = SignalEmitter::new(&self.conn, OBJECT_PATH)?;
        let mut p = iface.get_mut().await;

        let first = self.shown.is_none();
        let track_changed = self.shown.as_ref().is_none_or(|s| !same_track(s, &state));
        let meta_changed = track_changed || self.shown.as_ref().is_some_and(|s| s.duration != state.duration);
        let expected = p.position_us();
        let (was_playing, was_next, was_prev) = (p.playing, p.can_next, p.can_prev);

        if track_changed {
            self.serial += 1;
        }
        if meta_changed {
            let id = if track_changed { track_id(self.serial) } else { p.track_id.clone() };
            p.meta = Some(Meta::from_state(&state, id));
        }
        let position = micros(state.position);
        p.playing = state.playing;
        p.can_next = state.can_next;
        p.can_prev = state.can_prev;
        p.base_us = position;
        p.base_at = Instant::now();
        if meta_changed {
            p.track_id = p.meta.as_ref().map(|m| m.track_id.clone()).unwrap_or_default();
            p.metadata_changed(&ctxt).await?;
        }
        if first || was_playing != p.playing {
            p.playback_status_changed(&ctxt).await?;
        }
        if first || was_next != p.can_next {
            p.can_go_next_changed(&ctxt).await?;
        }
        if first || was_prev != p.can_prev {
            p.can_go_previous_changed(&ctxt).await?;
        }
        let seeked = !track_changed && (position - expected).abs() > SEEKED_THRESHOLD_US;
        drop(p);
        if seeked {
            Player::seeked(&ctxt, position).await?;
        }
        self.shown = Some(state);
        Ok(())
    }

    async fn clear(&mut self) -> zbus::Result<()> {
        let iface = self.player().await?;
        let ctxt = SignalEmitter::new(&self.conn, OBJECT_PATH)?;
        let mut p = iface.get_mut().await;
        p.playing = false;
        p.can_next = false;
        p.can_prev = false;
        p.meta = None;
        p.track_id.clear();
        p.base_us = 0;
        p.base_at = Instant::now();
        p.metadata_changed(&ctxt).await?;
        p.playback_status_changed(&ctxt).await?;
        p.can_go_next_changed(&ctxt).await?;
        p.can_go_previous_changed(&ctxt).await
    }
}

fn same_track(a: &NowPlaying, b: &NowPlaying) -> bool {
    a.title == b.title && a.artist == b.artist && a.cover_path == b.cover_path && a.cover_url == b.cover_url
}

fn track_id(serial: u64) -> String {
    format!("/com/attic/ruforge/track/{serial}")
}

fn micros(seconds: f64) -> i64 {
    if seconds.is_finite() {
        (seconds.max(0.0) * 1_000_000.0) as i64
    } else {
        0
    }
}

/// MPRIS wants `file://` for local art; the Explorer's https cover passes through.
fn art_url(state: &NowPlaying) -> Option<String> {
    if let Some(url) = state.cover_url.as_deref() {
        return Some(url.to_string());
    }
    let path = state.cover_path.as_deref()?;
    tauri::Url::from_file_path(path).ok().map(String::from)
}

struct Meta {
    track_id: String,
    title: String,
    artist: String,
    art_url: Option<String>,
    length_us: Option<i64>,
}

impl Meta {
    fn from_state(state: &NowPlaying, track_id: String) -> Self {
        let length = micros(state.duration);
        Self {
            track_id,
            title: state.title.clone(),
            artist: state.artist.clone(),
            art_url: art_url(state),
            length_us: (length > 0).then_some(length),
        }
    }

    fn to_dict(&self) -> HashMap<&'static str, Value<'static>> {
        let mut d = HashMap::new();
        let id = ObjectPath::try_from(self.track_id.clone())
            .unwrap_or_else(|_| ObjectPath::from_static_str_unchecked(NO_TRACK));
        d.insert("mpris:trackid", Value::from(id));
        d.insert("xesam:title", Value::from(self.title.clone()));
        if !self.artist.is_empty() {
            d.insert("xesam:artist", Value::from(vec![self.artist.clone()]));
        }
        if let Some(len) = self.length_us {
            d.insert("mpris:length", Value::from(len));
        }
        if let Some(url) = &self.art_url {
            d.insert("mpris:artUrl", Value::from(url.clone()));
        }
        d
    }
}

/// Where a relative `Seek` lands, in seconds, kept inside the track.
fn seek_target(position_us: i64, offset_us: i64, length_us: Option<i64>) -> f64 {
    let mut target = position_us.saturating_add(offset_us).max(0);
    if let Some(len) = length_us {
        target = target.min(len);
    }
    target as f64 / 1_000_000.0
}

/// `SetPosition` is for one track only and must stay inside it.
fn set_position_target(current_id: &str, track_id: &str, position_us: i64, length_us: Option<i64>) -> Option<f64> {
    let in_range = position_us >= 0 && length_us.is_none_or(|len| position_us <= len);
    (current_id == track_id && !current_id.is_empty() && in_range).then(|| position_us as f64 / 1_000_000.0)
}

/// The Position the bus reports: the last report plus the time since while playing.
fn live_position_us(base_us: i64, elapsed: Duration, playing: bool, length_us: Option<i64>) -> i64 {
    let mut pos = base_us;
    if playing {
        pos = pos.saturating_add(elapsed.as_micros().min(i64::MAX as u128) as i64);
    }
    length_us.map_or(pos, |len| pos.min(len))
}

struct Root {
    app: AppHandle,
}

#[interface(name = "org.mpris.MediaPlayer2")]
impl Root {
    fn raise(&self) {
        if let Some(w) = self.app.get_window("main") {
            let _ = w.show();
            let _ = w.unminimize();
            let _ = w.set_focus();
        }
    }

    // A widget must not be able to close the app.
    fn quit(&self) {}

    #[zbus(property)]
    fn can_quit(&self) -> bool {
        false
    }

    #[zbus(property)]
    fn can_raise(&self) -> bool {
        true
    }

    #[zbus(property)]
    fn has_track_list(&self) -> bool {
        false
    }

    #[zbus(property)]
    fn identity(&self) -> &str {
        "RuForge"
    }

    #[zbus(property)]
    fn supported_uri_schemes(&self) -> Vec<String> {
        Vec::new()
    }

    #[zbus(property)]
    fn supported_mime_types(&self) -> Vec<String> {
        Vec::new()
    }
}

struct Player {
    app: AppHandle,
    owner: Owner,
    playing: bool,
    can_next: bool,
    can_prev: bool,
    track_id: String,
    meta: Option<Meta>,
    base_us: i64,
    base_at: Instant,
}

impl Player {
    fn new(app: AppHandle, owner: Owner) -> Self {
        Self {
            app,
            owner,
            playing: false,
            can_next: false,
            can_prev: false,
            track_id: String::new(),
            meta: None,
            base_us: 0,
            base_at: Instant::now(),
        }
    }

    fn length_us(&self) -> Option<i64> {
        self.meta.as_ref().and_then(|m| m.length_us)
    }

    fn position_us(&self) -> i64 {
        live_position_us(self.base_us, self.base_at.elapsed(), self.playing, self.length_us())
    }

    fn act(&self, action: MediaControlAction) {
        send_action(&self.app, &self.owner, action);
    }
}

#[interface(name = "org.mpris.MediaPlayer2.Player")]
impl Player {
    fn next(&self) {
        self.act(MediaControlAction::Next);
    }

    fn previous(&self) {
        self.act(MediaControlAction::Prev);
    }

    fn pause(&self) {
        self.act(MediaControlAction::Pause);
    }

    fn play_pause(&self) {
        self.act(if self.playing { MediaControlAction::Pause } else { MediaControlAction::Play });
    }

    fn stop(&self) {
        self.act(MediaControlAction::Stop);
    }

    fn play(&self) {
        self.act(MediaControlAction::Play);
    }

    fn seek(&self, offset: i64) {
        let seconds = seek_target(self.position_us(), offset, self.length_us());
        self.act(MediaControlAction::Seek { seconds });
    }

    fn set_position(&self, track_id: ObjectPath<'_>, position: i64) {
        if let Some(seconds) = set_position_target(&self.track_id, track_id.as_str(), position, self.length_us()) {
            self.act(MediaControlAction::Seek { seconds });
        }
    }

    // Files open through the app's own flows, never from a bus caller.
    fn open_uri(&self, _uri: String) {}

    #[zbus(signal)]
    async fn seeked(emitter: &SignalEmitter<'_>, position: i64) -> zbus::Result<()>;

    #[zbus(property)]
    fn playback_status(&self) -> &'static str {
        match (&self.meta, self.playing) {
            (None, _) => "Stopped",
            (Some(_), true) => "Playing",
            (Some(_), false) => "Paused",
        }
    }

    #[zbus(property)]
    fn rate(&self) -> f64 {
        1.0
    }

    #[zbus(property)]
    fn metadata(&self) -> HashMap<&'static str, Value<'static>> {
        match &self.meta {
            Some(m) => m.to_dict(),
            None => HashMap::from([(
                "mpris:trackid",
                Value::from(ObjectPath::from_static_str_unchecked(NO_TRACK)),
            )]),
        }
    }

    #[zbus(property)]
    fn volume(&self) -> f64 {
        1.0
    }

    #[zbus(property(emits_changed_signal = "false"))]
    fn position(&self) -> i64 {
        self.position_us()
    }

    #[zbus(property)]
    fn minimum_rate(&self) -> f64 {
        1.0
    }

    #[zbus(property)]
    fn maximum_rate(&self) -> f64 {
        1.0
    }

    #[zbus(property)]
    fn can_go_next(&self) -> bool {
        self.can_next
    }

    #[zbus(property)]
    fn can_go_previous(&self) -> bool {
        self.can_prev
    }

    #[zbus(property)]
    fn can_play(&self) -> bool {
        true
    }

    #[zbus(property)]
    fn can_pause(&self) -> bool {
        true
    }

    #[zbus(property)]
    fn can_seek(&self) -> bool {
        true
    }

    #[zbus(property)]
    fn can_control(&self) -> bool {
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn playing(title: &str) -> NowPlaying {
        NowPlaying {
            title: title.into(),
            artist: "Artist".into(),
            cover_path: Some("/home/a b/cover #1.jpg".into()),
            cover_url: None,
            playing: true,
            muted: false,
            position: 12.5,
            duration: 200.0,
            can_prev: true,
            can_next: false,
        }
    }

    #[test]
    fn seconds_become_microseconds() {
        assert_eq!(micros(1.5), 1_500_000);
        assert_eq!(micros(-3.0), 0);
        assert_eq!(micros(f64::NAN), 0);
        assert_eq!(micros(f64::INFINITY), 0);
    }

    #[test]
    fn local_cover_is_an_escaped_file_url() {
        assert_eq!(art_url(&playing("t")).as_deref(), Some("file:///home/a%20b/cover%20%231.jpg"));
        let mut remote = playing("t");
        remote.cover_url = Some("https://i.ytimg.com/vi/a/hq.jpg".into());
        assert_eq!(art_url(&remote).as_deref(), Some("https://i.ytimg.com/vi/a/hq.jpg"));
        remote.cover_url = None;
        remote.cover_path = Some("relative.jpg".into());
        assert_eq!(art_url(&remote), None);
    }

    #[test]
    fn metadata_dict_carries_the_mpris_keys() {
        let d = Meta::from_state(&playing("Song"), track_id(3)).to_dict();
        assert_eq!(d["mpris:length"], Value::from(200_000_000_i64));
        assert_eq!(d["xesam:title"], Value::from("Song".to_string()));
        assert!(d.contains_key("mpris:artUrl") && d.contains_key("xesam:artist"));
        let mut live = playing("Live");
        live.duration = 0.0;
        live.artist.clear();
        let d = Meta::from_state(&live, track_id(4)).to_dict();
        assert!(!d.contains_key("mpris:length") && !d.contains_key("xesam:artist"));
    }

    #[test]
    fn relative_seek_stays_inside_the_track() {
        assert_eq!(seek_target(10_000_000, -3_000_000, Some(60_000_000)), 7.0);
        assert_eq!(seek_target(10_000_000, -30_000_000, Some(60_000_000)), 0.0);
        assert_eq!(seek_target(50_000_000, 30_000_000, Some(60_000_000)), 60.0);
        assert_eq!(seek_target(50_000_000, 30_000_000, None), 80.0);
    }

    #[test]
    fn set_position_checks_track_and_range() {
        let id = track_id(1);
        assert_eq!(set_position_target(&id, &id, 5_000_000, Some(10_000_000)), Some(5.0));
        assert_eq!(set_position_target(&id, &track_id(2), 5_000_000, None), None);
        assert_eq!(set_position_target(&id, &id, 11_000_000, Some(10_000_000)), None);
        assert_eq!(set_position_target(&id, &id, -1, None), None);
        assert_eq!(set_position_target("", "", 0, None), None);
    }

    #[test]
    fn position_advances_only_while_playing_and_stops_at_the_end() {
        let one_s = Duration::from_secs(1);
        assert_eq!(live_position_us(2_000_000, one_s, true, None), 3_000_000);
        assert_eq!(live_position_us(2_000_000, one_s, false, None), 2_000_000);
        assert_eq!(live_position_us(2_000_000, one_s, true, Some(2_500_000)), 2_500_000);
    }
}
