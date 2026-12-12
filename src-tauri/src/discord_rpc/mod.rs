mod activity;
pub mod commands;
mod cover;
mod worker;

use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex, OnceLock};
use std::thread::{self, JoinHandle};
use std::time::Instant;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

pub use activity::DiscordActivityPayload;
use worker::{Hooks, Worker, WorkerMsg};

/// Empty ping, no payload: the Settings row pulls the value through `discord_rpc_status`.
const STATUS_EVENT: &str = "discord-rpc-status";

/// Shared with in-flight cover lookups so they can report back without keeping the worker's
/// channel open: `shutdown` empties it and the worker sees the disconnect.
type Mailbox = Arc<Mutex<Option<Sender<WorkerMsg>>>>;

fn post(mailbox: &Mailbox, msg: WorkerMsg) {
    if let Some(tx) = mailbox.lock().ok().as_deref().and_then(Option::as_ref) {
        let _ = tx.send(msg);
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum DiscordRpcConnection {
    Disabled,
    Disconnected,
    Connected,
}

pub struct DiscordRpcState {
    mailbox: Mailbox,
    connection: Arc<Mutex<DiscordRpcConnection>>,
    app: Arc<OnceLock<AppHandle>>,
    join: Mutex<Option<JoinHandle<()>>>,
}

impl DiscordRpcState {
    pub fn new() -> Self {
        let (tx, rx) = mpsc::channel();
        let mailbox: Mailbox = Arc::new(Mutex::new(Some(tx)));
        let connection = Arc::new(Mutex::new(DiscordRpcConnection::Disabled));
        let app: Arc<OnceLock<AppHandle>> = Arc::new(OnceLock::new());
        let hooks = Hooks {
            connect: Box::new(worker::connect_discord),
            request_cover: {
                let mailbox = Arc::clone(&mailbox);
                Box::new(move |release_id| {
                    let mailbox = Arc::clone(&mailbox);
                    tauri::async_runtime::spawn(async move {
                        let result = cover::resolve(&release_id).await.map_err(|_| ());
                        post(&mailbox, WorkerMsg::Cover(release_id, result));
                    });
                })
            },
            notify: {
                let app = Arc::clone(&app);
                Box::new(move || {
                    if let Some(app) = app.get() {
                        let _ = app.emit_to("main", STATUS_EVENT, ());
                    }
                })
            },
        };
        let worker_connection = Arc::clone(&connection);
        let join = thread::Builder::new()
            .name("discord-rpc".into())
            .spawn(move || {
                worker::run(rx, Worker::new(worker_connection, hooks, Instant::now()));
            })
            .expect("discord-rpc worker thread");
        Self {
            mailbox,
            connection,
            app,
            join: Mutex::new(Some(join)),
        }
    }

    /// Lets the worker ping the main webview when the connection changes.
    pub fn attach(&self, app: AppHandle) {
        let _ = self.app.set(app);
    }

    fn send(&self, msg: WorkerMsg) {
        post(&self.mailbox, msg);
    }

    pub fn set_enabled(&self, enabled: bool) {
        self.send(WorkerMsg::SetEnabled(enabled));
    }

    pub fn set_activity(&self, payload: DiscordActivityPayload) {
        self.send(WorkerMsg::SetActivity(payload.into()));
    }

    pub fn clear_activity(&self) {
        self.send(WorkerMsg::Clear);
    }

    pub fn connection(&self) -> DiscordRpcConnection {
        self.connection
            .lock()
            .map(|c| *c)
            .unwrap_or(DiscordRpcConnection::Disconnected)
    }

    /// Clears the card and closes the pipe before exit; Discord keeps showing a card
    /// for a few seconds after the process dies otherwise.
    pub fn shutdown(&self) {
        if let Ok(mut tx) = self.mailbox.lock() {
            tx.take();
        }
        let join = self.join.lock().ok().and_then(|mut j| j.take());
        if let Some(join) = join {
            let _ = join.join();
        }
    }
}
