use std::collections::{HashMap, VecDeque};
use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use discord_rich_presence::{DiscordIpc, DiscordIpcClient};

use super::activity::PresenceActivity;
use super::DiscordRpcConnection;

const CLIENT_ID: &str = "1535637767730626720";
/// Discord allows 5 SET_ACTIVITY calls (clears included) per 20s. A budget instead of a
/// fixed gap lets a pause, seek or track change land at once; staying one under keeps a
/// send that races the window edge from being the one Discord drops.
const SEND_BUDGET: usize = 4;
const SEND_WINDOW: Duration = Duration::from_secs(20);
/// Clear the card if the main webview stops heartbeating (destroyed or hung).
const STALE_AFTER: Duration = Duration::from_secs(45);
/// The IPC crate never reads replies, so only a write tells a closed pipe from an idle one.
/// Rewriting the card this often finds a Discord that quit or restarted.
const PROBE_AFTER: Duration = Duration::from_secs(60);
const BACKOFF_STEPS: &[Duration] = &[
    Duration::from_secs(2),
    Duration::from_secs(5),
    Duration::from_secs(15),
    Duration::from_secs(30),
];
/// A new track waits this long for its album cover so one send carries both; after it
/// the thumbnail goes out and the cover follows when it lands.
const COVER_HOLD: Duration = Duration::from_secs(2);
const COVER_RETRY_AFTER: Duration = Duration::from_secs(60);
const COVER_CACHE_MAX: usize = 256;
/// Keeps a deadline that is already due from turning the loop into a spin.
const MIN_WAIT: Duration = Duration::from_millis(20);

pub(super) enum WorkerMsg {
    SetEnabled(bool),
    SetActivity(PresenceActivity),
    Clear,
    /// A finished cover lookup: `Ok(None)` is a release without a front cover.
    Cover(String, Result<Option<String>, ()>),
}

/// The slice of the Discord pipe the worker drives, so tests can swap in a fake.
pub(super) trait Ipc {
    fn set(&mut self, activity: &PresenceActivity) -> Result<(), ()>;
    fn clear(&mut self) -> Result<(), ()>;
    /// Best effort: clears the card and closes the pipe.
    fn shutdown(&mut self);
}

struct DiscordClient(DiscordIpcClient);

impl Ipc for DiscordClient {
    fn set(&mut self, activity: &PresenceActivity) -> Result<(), ()> {
        self.0.set_activity(activity.to_activity()).map_err(|_| ())
    }

    fn clear(&mut self) -> Result<(), ()> {
        self.0.clear_activity().map_err(|_| ())
    }

    fn shutdown(&mut self) {
        let _ = self.0.clear_activity();
        let _ = self.0.close();
    }
}

pub(super) fn connect_discord() -> Option<Box<dyn Ipc>> {
    let mut client = DiscordIpcClient::new(CLIENT_ID);
    client.connect().ok()?;
    Some(Box::new(DiscordClient(client)))
}

pub(super) struct Hooks {
    pub connect: Box<dyn FnMut() -> Option<Box<dyn Ipc>> + Send>,
    /// Starts a lookup that ends in a `WorkerMsg::Cover`.
    pub request_cover: Box<dyn Fn(String) + Send>,
    /// Runs after the connection value changes.
    pub notify: Box<dyn Fn() + Send>,
}

enum Cover {
    Pending,
    Known(Option<String>),
    Failed(Instant),
}

pub(super) struct Worker {
    connection: Arc<Mutex<DiscordRpcConnection>>,
    hooks: Hooks,
    enabled: bool,
    client: Option<Box<dyn Ipc>>,
    /// What the webview last asked for; None asks for a cleared card.
    wanted: Option<PresenceActivity>,
    /// `wanted` with its cover filled in. Lags behind it while a new track waits for the cover.
    desired: Option<PresenceActivity>,
    /// What Discord shows now, as far as this connection knows.
    shown: Option<PresenceActivity>,
    covers: HashMap<String, Cover>,
    hold_until: Option<Instant>,
    sends: VecDeque<Instant>,
    last_write_at: Option<Instant>,
    last_ui_at: Option<Instant>,
    backoff_idx: usize,
    next_connect_at: Instant,
}

impl Worker {
    pub(super) fn new(connection: Arc<Mutex<DiscordRpcConnection>>, hooks: Hooks, now: Instant) -> Self {
        Self {
            connection,
            hooks,
            enabled: false,
            client: None,
            wanted: None,
            desired: None,
            shown: None,
            covers: HashMap::new(),
            hold_until: None,
            sends: VecDeque::with_capacity(SEND_BUDGET),
            last_write_at: None,
            last_ui_at: None,
            backoff_idx: 0,
            next_connect_at: now,
        }
    }

    fn dirty(&self) -> bool {
        self.desired != self.shown
    }

    fn set_connection(&self, next: DiscordRpcConnection) {
        let changed = self.connection.lock().is_ok_and(|mut c| {
            let changed = *c != next;
            *c = next;
            changed
        });
        if changed {
            (self.hooks.notify)();
        }
    }

    fn want(&mut self, next: Option<PresenceActivity>, now: Instant) {
        let release = |a: &Option<PresenceActivity>| a.as_ref().and_then(|a| a.release_id().map(str::to_owned));
        if release(&self.wanted) != release(&next) {
            self.hold_until = None;
        }
        self.wanted = next;
        self.retarget(now);
    }

    /// `Some(cover)` once the lookup for `id` has an answer; `None` while it is in flight.
    fn cover_for(&mut self, id: &str, now: Instant) -> Option<Option<String>> {
        match self.covers.get(id) {
            Some(Cover::Known(url)) => return Some(url.clone()),
            Some(Cover::Failed(retry_at)) if now < *retry_at => return Some(None),
            Some(Cover::Pending) => return None,
            _ => {}
        }
        if self.covers.len() >= COVER_CACHE_MAX {
            self.covers.retain(|_, c| matches!(c, Cover::Pending));
        }
        self.covers.insert(id.to_owned(), Cover::Pending);
        (self.hooks.request_cover)(id.to_owned());
        None
    }

    fn retarget(&mut self, now: Instant) {
        let Some(wanted) = self.wanted.clone() else {
            self.desired = None;
            self.hold_until = None;
            return;
        };
        let cover = match wanted.release_id() {
            None => Some(None),
            Some(id) => self.cover_for(id, now),
        };
        match cover {
            Some(cover) => {
                self.hold_until = None;
                self.desired = Some(wanted.with_cover(cover.as_deref()));
            }
            None => {
                let until = *self.hold_until.get_or_insert(now + COVER_HOLD);
                if now >= until {
                    self.desired = Some(wanted.with_cover(None));
                }
            }
        }
    }

    fn close(&mut self) {
        if let Some(mut c) = self.client.take() {
            c.shutdown();
        }
        self.shown = None;
        if self.enabled {
            self.set_connection(DiscordRpcConnection::Disconnected);
        }
    }

    pub(super) fn handle(&mut self, msg: WorkerMsg, now: Instant) {
        match msg {
            WorkerMsg::SetEnabled(next) => {
                self.enabled = next;
                self.backoff_idx = 0;
                self.next_connect_at = now;
                if next {
                    if self.client.is_none() {
                        self.set_connection(DiscordRpcConnection::Disconnected);
                    }
                } else {
                    self.want(None, now);
                    self.close();
                    self.last_ui_at = None;
                    self.set_connection(DiscordRpcConnection::Disabled);
                }
            }
            WorkerMsg::SetActivity(activity) => {
                self.last_ui_at = Some(now);
                self.want(Some(activity), now);
            }
            WorkerMsg::Clear => {
                self.last_ui_at = Some(now);
                self.want(None, now);
            }
            WorkerMsg::Cover(id, result) => {
                let cover = match result {
                    Ok(url) => Cover::Known(url),
                    Err(()) => Cover::Failed(now + COVER_RETRY_AFTER),
                };
                self.covers.insert(id, cover);
                self.retarget(now);
            }
        }
    }

    fn connect(&mut self, now: Instant) {
        if now < self.next_connect_at {
            return;
        }
        if let Some(client) = (self.hooks.connect)() {
            self.client = Some(client);
            self.backoff_idx = 0;
            self.shown = None;
            self.last_write_at = Some(now);
            self.set_connection(DiscordRpcConnection::Connected);
        } else {
            self.next_connect_at = now + BACKOFF_STEPS[self.backoff_idx];
            self.backoff_idx = (self.backoff_idx + 1).min(BACKOFF_STEPS.len() - 1);
        }
    }

    pub(super) fn step(&mut self, now: Instant) {
        if !self.enabled {
            return;
        }
        let stale = self
            .last_ui_at
            .is_some_and(|t| now.saturating_duration_since(t) >= STALE_AFTER);
        if self.desired.is_some() && stale {
            self.last_ui_at = None;
            self.want(None, now);
        }
        self.retarget(now);
        if self.client.is_none() {
            self.connect(now);
        }
        while self
            .sends
            .front()
            .is_some_and(|t| now.saturating_duration_since(*t) >= SEND_WINDOW)
        {
            self.sends.pop_front();
        }
        let probe = self
            .last_write_at
            .is_some_and(|t| now.saturating_duration_since(t) >= PROBE_AFTER);
        if !(self.dirty() || probe) || self.sends.len() >= SEND_BUDGET {
            return;
        }
        let Some(client) = self.client.as_mut() else { return };
        let sent = match &self.desired {
            Some(activity) => client.set(activity),
            None => client.clear(),
        };
        if sent.is_ok() {
            self.sends.push_back(now);
            self.shown = self.desired.clone();
            self.last_write_at = Some(now);
        } else {
            self.close();
            self.next_connect_at = now + BACKOFF_STEPS[0];
        }
    }

    fn next_deadline(&self, now: Instant) -> Option<Instant> {
        if self.client.is_none() {
            return Some(self.next_connect_at);
        }
        let mut next: Option<Instant> = None;
        let mut at = |t: Instant| next = Some(next.map_or(t, |n| n.min(t)));
        if let Some(hold) = self.hold_until.filter(|h| *h > now) {
            at(hold);
        }
        if let Some(t) = self.last_ui_at.filter(|_| self.desired.is_some()) {
            at(t + STALE_AFTER);
        }
        let write_due = if self.dirty() {
            Some(now)
        } else {
            self.last_write_at.map(|t| t + PROBE_AFTER)
        };
        if let Some(due) = write_due {
            let budget_free = match self.sends.front() {
                Some(oldest) if self.sends.len() >= SEND_BUDGET => *oldest + SEND_WINDOW,
                _ => due,
            };
            at(due.max(budget_free));
        }
        next
    }

    /// How long the loop may sleep: until the next deadline. None blocks until a message.
    pub(super) fn next_wait(&self, now: Instant) -> Option<Duration> {
        if !self.enabled {
            return None;
        }
        self.next_deadline(now)
            .map(|d| d.saturating_duration_since(now).max(MIN_WAIT))
    }
}

pub(super) fn run(rx: Receiver<WorkerMsg>, mut w: Worker) {
    loop {
        let first = match w.next_wait(Instant::now()) {
            None => rx.recv().map_err(|_| RecvTimeoutError::Disconnected),
            Some(wait) => rx.recv_timeout(wait),
        };
        let now = Instant::now();
        match first {
            Ok(msg) => w.handle(msg, now),
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => {
                w.close();
                break;
            }
        }
        while let Ok(msg) = rx.try_recv() {
            w.handle(msg, now);
        }
        w.step(now);
    }
}
