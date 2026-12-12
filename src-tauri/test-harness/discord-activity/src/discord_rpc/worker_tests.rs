use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use super::activity::{DiscordActivityKind, DiscordActivityPayload, PresenceActivity, StatusLine};
use super::worker::{Hooks, Ipc, Worker, WorkerMsg};
use super::DiscordRpcConnection;

const MBID: &str = "9c8b1a52-3e47-4e0c-8f0a-5d2f6b7a1c3d";
const ALBUM: &str = "https://ia800.us.archive.org/1/items/x/front.jpg";

#[derive(Default)]
struct Pipe {
    /// Discord is running: connects succeed and open pipes accept writes.
    up: bool,
    writes: Vec<&'static str>,
    cover_requests: Vec<String>,
}

struct FakeIpc(Arc<Mutex<Pipe>>);

impl FakeIpc {
    fn write(&self, kind: &'static str) -> Result<(), ()> {
        let mut pipe = self.0.lock().unwrap();
        if !pipe.up {
            return Err(());
        }
        pipe.writes.push(kind);
        Ok(())
    }
}

impl Ipc for FakeIpc {
    fn set(&mut self, _: &PresenceActivity) -> Result<(), ()> {
        self.write("set")
    }
    fn clear(&mut self) -> Result<(), ()> {
        self.write("clear")
    }
    fn shutdown(&mut self) {}
}

struct Rig {
    worker: Worker,
    pipe: Arc<Mutex<Pipe>>,
    connection: Arc<Mutex<DiscordRpcConnection>>,
    pings: Arc<AtomicUsize>,
    t0: Instant,
}

impl Rig {
    fn new() -> Self {
        let pipe = Arc::new(Mutex::new(Pipe { up: true, ..Pipe::default() }));
        let connection = Arc::new(Mutex::new(DiscordRpcConnection::Disabled));
        let pings = Arc::new(AtomicUsize::new(0));
        let t0 = Instant::now();
        let hooks = Hooks {
            connect: {
                let pipe = Arc::clone(&pipe);
                Box::new(move || {
                    let up = pipe.lock().unwrap().up;
                    up.then(|| Box::new(FakeIpc(Arc::clone(&pipe))) as Box<dyn Ipc>)
                })
            },
            request_cover: {
                let pipe = Arc::clone(&pipe);
                Box::new(move |id| pipe.lock().unwrap().cover_requests.push(id))
            },
            notify: {
                let pings = Arc::clone(&pings);
                Box::new(move || {
                    pings.fetch_add(1, Ordering::SeqCst);
                })
            },
        };
        Self { worker: Worker::new(Arc::clone(&connection), hooks, t0), pipe, connection, pings, t0 }
    }

    fn at(&self, secs: f64) -> Instant {
        self.t0 + Duration::from_secs_f64(secs)
    }

    fn send(&mut self, msg: WorkerMsg, secs: f64) {
        let now = self.at(secs);
        self.worker.handle(msg, now);
        self.worker.step(now);
    }

    fn step(&mut self, secs: f64) {
        self.worker.step(self.at(secs));
    }

    fn writes(&self) -> Vec<&'static str> {
        self.pipe.lock().unwrap().writes.clone()
    }

    fn state(&self) -> DiscordRpcConnection {
        *self.connection.lock().unwrap()
    }

    fn wait(&self, secs: f64) -> Option<f64> {
        self.worker.next_wait(self.at(secs)).map(|d| d.as_secs_f64())
    }
}

fn payload(details: &str) -> DiscordActivityPayload {
    DiscordActivityPayload {
        kind: DiscordActivityKind::Listening,
        details: Some(details.into()),
        state: Some("Artist".into()),
        start_timestamp: None,
        end_timestamp: None,
        show_cover: false,
        mb_release_id: None,
        large_text: None,
        youtube_id: None,
        status_line: StatusLine::State,
    }
}

fn card(details: &str) -> WorkerMsg {
    WorkerMsg::SetActivity(payload(details).into())
}

fn album_card(details: &str) -> WorkerMsg {
    let mut p = payload(details);
    p.show_cover = true;
    p.mb_release_id = Some(MBID.into());
    p.youtube_id = Some("dQw4w9WgXcQ".into());
    WorkerMsg::SetActivity(p.into())
}

#[test]
fn identical_cards_are_not_sent_twice() {
    let mut rig = Rig::new();
    rig.send(WorkerMsg::SetEnabled(true), 0.0);
    rig.send(card("Song A"), 0.1);
    rig.send(card("Song A"), 0.2);
    assert_eq!(rig.writes(), ["set"]);
}

#[test]
fn send_budget_holds_the_fifth_change_until_the_window_moves() {
    let mut rig = Rig::new();
    rig.send(WorkerMsg::SetEnabled(true), 0.0);
    for (i, name) in ["Song A", "Song B", "Song C", "Song D", "Song E"].iter().enumerate() {
        rig.send(card(name), 1.0 + i as f64);
    }
    assert_eq!(rig.writes().len(), 4);
    // Sleeps until the oldest send leaves the 20s window instead of polling.
    let wait = rig.wait(5.0).unwrap();
    assert!((15.9..16.1).contains(&wait), "waited {wait}");
    rig.step(20.9);
    assert_eq!(rig.writes().len(), 4);
    rig.step(21.1);
    assert_eq!(rig.writes().len(), 5);
}

#[test]
fn a_silent_webview_clears_the_card_and_idle_waits_for_the_next_deadline() {
    let mut rig = Rig::new();
    rig.send(WorkerMsg::SetEnabled(true), 0.0);
    rig.send(card("Song A"), 1.0);
    let wait = rig.wait(2.0).unwrap();
    assert!((43.9..44.1).contains(&wait), "waited {wait}");
    rig.step(46.1);
    assert_eq!(rig.writes(), ["set", "clear"]);
    assert_eq!(rig.state(), DiscordRpcConnection::Connected);
}

#[test]
fn a_dead_pipe_is_found_by_the_heartbeat_and_the_card_returns_after_reconnect() {
    let mut rig = Rig::new();
    rig.send(WorkerMsg::SetEnabled(true), 0.0);
    rig.send(card("Song A"), 1.0);
    // Keep the webview heartbeat alive so the stale clear does not interfere.
    rig.send(card("Song A"), 30.0);
    assert_eq!(rig.state(), DiscordRpcConnection::Connected);

    rig.pipe.lock().unwrap().up = false;
    rig.send(card("Song A"), 59.0);
    assert_eq!(rig.state(), DiscordRpcConnection::Connected, "no write yet, so nothing noticed");
    rig.step(62.0);
    assert_eq!(rig.state(), DiscordRpcConnection::Disconnected);

    rig.pipe.lock().unwrap().up = true;
    rig.send(card("Song A"), 75.0);
    assert_eq!(rig.state(), DiscordRpcConnection::Connected);
    assert_eq!(rig.writes(), ["set", "set"], "the card is resent on the new connection");
}

#[test]
fn connection_pings_only_when_the_value_changes() {
    let mut rig = Rig::new();
    rig.send(WorkerMsg::SetEnabled(true), 0.0);
    let after_connect = rig.pings.load(Ordering::SeqCst);
    assert_eq!(after_connect, 2, "Disconnected then Connected");
    rig.step(0.5);
    rig.step(1.0);
    assert_eq!(rig.pings.load(Ordering::SeqCst), after_connect);
    rig.send(WorkerMsg::SetEnabled(false), 2.0);
    assert_eq!(rig.state(), DiscordRpcConnection::Disabled);
    assert_eq!(rig.pings.load(Ordering::SeqCst), after_connect + 1);
}

#[test]
fn a_new_track_waits_for_its_cover_so_one_send_carries_both() {
    let mut rig = Rig::new();
    rig.send(WorkerMsg::SetEnabled(true), 0.0);
    rig.send(album_card("Song A"), 1.0);
    assert_eq!(rig.pipe.lock().unwrap().cover_requests, [MBID]);
    assert!(rig.writes().is_empty());
    rig.send(WorkerMsg::Cover(MBID.into(), Ok(Some(ALBUM.into()))), 1.5);
    assert_eq!(rig.writes(), ["set"]);
    // The same album again is served from the cache.
    rig.send(album_card("Song B"), 2.0);
    assert_eq!(rig.pipe.lock().unwrap().cover_requests.len(), 1);
    assert_eq!(rig.writes().len(), 2);
}

#[test]
fn a_slow_cover_sends_the_thumbnail_after_the_hold_and_the_cover_follows() {
    let mut rig = Rig::new();
    rig.send(WorkerMsg::SetEnabled(true), 0.0);
    rig.send(album_card("Song A"), 1.0);
    let wait = rig.wait(1.0).unwrap();
    assert!((1.9..2.1).contains(&wait), "waited {wait}");
    rig.step(3.1);
    assert_eq!(rig.writes(), ["set"]);
    rig.send(WorkerMsg::Cover(MBID.into(), Ok(Some(ALBUM.into()))), 4.0);
    assert_eq!(rig.writes(), ["set", "set"]);
}

#[test]
fn a_failed_cover_lookup_falls_back_at_once_and_retries_after_a_minute() {
    let mut rig = Rig::new();
    rig.send(WorkerMsg::SetEnabled(true), 0.0);
    rig.send(album_card("Song A"), 1.0);
    rig.send(WorkerMsg::Cover(MBID.into(), Err(())), 1.2);
    assert_eq!(rig.writes(), ["set"]);
    rig.send(album_card("Song B"), 5.0);
    assert_eq!(rig.pipe.lock().unwrap().cover_requests.len(), 1);
    rig.send(album_card("Song C"), 70.0);
    assert_eq!(rig.pipe.lock().unwrap().cover_requests.len(), 2);
}
