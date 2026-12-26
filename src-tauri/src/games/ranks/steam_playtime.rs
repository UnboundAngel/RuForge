//! Steam's own playtime from the signed-in account's `localconfig.vdf`, so ranks reach back before
//! RuForge recorded sessions. Read-only, and reparsed only when the file changes.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::SystemTime;

use crate::games::game_folder::{vdf_app_playtimes, SteamAppPlay};
use crate::games::game_install::{read_capped_to, steam_roots};

/// Years of per-app state in a big library stay far under this; a bigger file is not a localconfig.
const MAX_LOCALCONFIG_BYTES: u64 = 32 * 1024 * 1024;
/// `userdata` holds one folder per account that ever signed in on this machine.
const MAX_ACCOUNTS: usize = 64;

type Stamp = (PathBuf, SystemTime, u64);
type Playtimes = Arc<BTreeMap<u32, SteamAppPlay>>;

static CACHE: Mutex<Option<(Stamp, Playtimes)>> = Mutex::new(None);

fn is_real_dir(path: &std::path::Path) -> bool {
    std::fs::symlink_metadata(path).is_ok_and(|m| m.is_dir())
}

/// The account that used Steam last owns the newest `localconfig.vdf`.
fn newest_localconfig() -> Option<Stamp> {
    let mut best: Option<Stamp> = None;
    for root in steam_roots() {
        let Ok(dir) = std::fs::read_dir(root.join("userdata")) else {
            continue;
        };
        for entry in dir.flatten().take(MAX_ACCOUNTS) {
            let account = entry.file_name().to_str().is_some_and(|n| !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()));
            let config = entry.path().join("config");
            if !account || !entry.file_type().is_ok_and(|t| t.is_dir()) || !is_real_dir(&config) {
                continue;
            }
            let path = config.join("localconfig.vdf");
            let Some((modified, len)) = std::fs::symlink_metadata(&path)
                .ok()
                .filter(|m| m.is_file())
                .and_then(|m| Some((m.modified().ok()?, m.len())))
            else {
                continue;
            };
            if best.as_ref().is_none_or(|(_, m, _)| modified > *m) {
                best = Some((path, modified, len));
            }
        }
    }
    best
}

/// Playtime per Steam app id, empty when Steam is missing or unreadable.
pub(crate) fn steam_playtimes() -> Playtimes {
    let Some(stamp) = newest_localconfig() else {
        return Playtimes::default();
    };
    let mut cache = CACHE.lock().unwrap_or_else(|e| e.into_inner());
    if let Some((_, map)) = cache.as_ref().filter(|(seen, _)| *seen == stamp) {
        return map.clone();
    }
    let map: Playtimes = Arc::new(read_capped_to(&stamp.0, MAX_LOCALCONFIG_BYTES).map(|t| vdf_app_playtimes(&t)).unwrap_or_default());
    *cache = Some((stamp, map.clone()));
    map
}
