//! One measurement per file at a time, shared by playback requests and the background queue: a
//! second request for the same path waits for the first and then reads its cached result.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, OnceLock};
use tokio::sync::{Mutex as AsyncMutex, OwnedMutexGuard};

type Slots = HashMap<String, Arc<AsyncMutex<()>>>;

fn slots() -> std::sync::MutexGuard<'static, Slots> {
    static S: OnceLock<Mutex<Slots>> = OnceLock::new();
    S.get_or_init(Mutex::default).lock().unwrap_or_else(|e| e.into_inner())
}

pub(crate) struct Flight {
    key: String,
    guard: Option<OwnedMutexGuard<()>>,
}

pub(crate) async fn enter(path: &str) -> Flight {
    // Playback sends paths decoded from asset URLs with forward slashes; the library walk uses backslashes.
    // Windows paths are case-insensitive; on Linux a backslash is a legal filename character.
    let key = if cfg!(windows) { path.replace('/', "\\").to_lowercase() } else { path.to_string() };
    let slot = slots().entry(key.clone()).or_default().clone();
    Flight { key, guard: Some(slot.lock_owned().await) }
}

/// True while any file is being measured.
pub(crate) fn any_active() -> bool {
    !slots().is_empty()
}

impl Drop for Flight {
    fn drop(&mut self) {
        drop(self.guard.take());
        let mut map = slots();
        // A waiter still holds a clone, so only an unshared slot is removed.
        if map.get(&self.key).is_some_and(|a| Arc::strong_count(a) == 1) {
            map.remove(&self.key);
        }
    }
}
