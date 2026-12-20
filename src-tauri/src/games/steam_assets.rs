//! Real Steam library art paths. Newer apps keep their art under a hashed folder, so the plain
//! `library_600x900.jpg` links miss; Steam's keyless store service names the actual files.
//! Only app ids leave the machine.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::games::game_search::{store_client, store_json, Store};

const ASSETS_DIR: &str = "steam-assets";
const ASSETS_FRESH: Duration = Duration::from_secs(7 * 24 * 60 * 60);
/// A failed lookup is not retried for this long, so rerenders do not hammer Steam.
const MISS_TTL: Duration = Duration::from_secs(10 * 60);
/// Steam answers a hundred ids at once; a page asking for more is not one of ours.
const MAX_IDS: usize = 100;
const ASSET_BASE: &str = "https://shared.akamai.steamstatic.com/store_item_assets/";
const ICON_BASE: &str = "https://cdn.fastly.steamstatic.com/steamcommunity/public/images/apps";

/// Full URLs, best first. Empty lists mean Steam has no such piece for the app.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SteamAssets {
    pub cover: Vec<String>,
    pub hero: Vec<String>,
    pub logo: Vec<String>,
    pub header: Vec<String>,
    pub icon: Option<String>,
}

#[derive(Deserialize)]
struct Envelope {
    response: ItemsResponse,
}

#[derive(Deserialize, Default)]
struct ItemsResponse {
    #[serde(default)]
    store_items: Vec<StoreItem>,
}

#[derive(Deserialize)]
struct StoreItem {
    appid: Option<u64>,
    #[serde(default)]
    success: Option<u32>,
    assets: Option<RawAssets>,
}

#[derive(Deserialize, Default)]
struct RawAssets {
    asset_url_format: Option<String>,
    library_capsule: Option<String>,
    library_capsule_2x: Option<String>,
    library_hero: Option<String>,
    library_hero_2x: Option<String>,
    library_logo: Option<String>,
    library_logo_2x: Option<String>,
    header: Option<String>,
    header_2x: Option<String>,
    main_capsule: Option<String>,
    community_icon: Option<String>,
}

/// File names come from Steam's reply; anything that could leave the app's asset folder is dropped.
fn safe_file(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 200
        && !name.contains("..")
        && !name.starts_with('/')
        && name.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '/' | '_' | '-' | '.'))
}

fn assets_from(app_id: u64, raw: &RawAssets) -> SteamAssets {
    let format = raw
        .asset_url_format
        .as_deref()
        .filter(|f| f.starts_with(&format!("steam/apps/{app_id}/")) && f.contains("${FILENAME}"));
    let url = |name: &Option<String>| -> Option<String> {
        let name = name.as_deref().filter(|n| safe_file(n))?;
        Some(format!("{ASSET_BASE}{}", format?.replace("${FILENAME}", name)))
    };
    let list = |names: &[&Option<String>]| names.iter().filter_map(|n| url(n)).collect::<Vec<_>>();
    let icon = raw
        .community_icon
        .as_deref()
        .filter(|h| !h.is_empty() && h.len() <= 64 && h.chars().all(|c| c.is_ascii_hexdigit()))
        .map(|h| format!("{ICON_BASE}/{app_id}/{h}.jpg"));
    SteamAssets {
        cover: list(&[&raw.library_capsule_2x, &raw.library_capsule]),
        hero: list(&[&raw.library_hero_2x, &raw.library_hero, &raw.header_2x, &raw.header]),
        logo: list(&[&raw.library_logo_2x, &raw.library_logo]),
        header: list(&[&raw.header, &raw.main_capsule]),
        icon,
    }
}

fn misses() -> &'static Mutex<HashMap<u64, Instant>> {
    static MISSES: OnceLock<Mutex<HashMap<u64, Instant>>> = OnceLock::new();
    MISSES.get_or_init(Default::default)
}

fn recently_missed(id: u64) -> bool {
    misses()
        .lock()
        .ok()
        .and_then(|m| m.get(&id).copied())
        .is_some_and(|at| at.elapsed() < MISS_TTL)
}

fn note_misses(ids: &[u64]) {
    if let Ok(mut m) = misses().lock() {
        m.retain(|_, at| at.elapsed() < MISS_TTL);
        for id in ids {
            m.insert(*id, Instant::now());
        }
    }
}

fn cache_path(app: &AppHandle, id: u64) -> Option<PathBuf> {
    app.path().app_cache_dir().ok().map(|d| d.join(ASSETS_DIR).join(format!("{id}.json")))
}

fn read_cached(path: &PathBuf) -> Option<(SteamAssets, bool)> {
    let assets = serde_json::from_slice(&std::fs::read(path).ok()?).ok()?;
    let fresh = std::fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| SystemTime::now().duration_since(t).ok())
        .is_some_and(|age| age < ASSETS_FRESH);
    Some((assets, fresh))
}

async fn fetch(ids: &[u64]) -> Result<HashMap<u64, SteamAssets>, String> {
    let input = serde_json::json!({
        "ids": ids.iter().map(|id| serde_json::json!({ "appid": id })).collect::<Vec<_>>(),
        "context": { "language": "english", "country_code": "US" },
        "data_request": { "include_assets": true },
    });
    let env: Envelope = store_json(
        Store::Steam,
        store_client()
            .get("https://api.steampowered.com/IStoreBrowseService/GetItems/v1/")
            .query(&[("input_json", input.to_string())]),
    )
    .await?;
    Ok(env
        .response
        .store_items
        .into_iter()
        .filter(|item| item.success.unwrap_or(1) == 1)
        .filter_map(|item| {
            let id = item.appid.filter(|id| ids.contains(id))?;
            Some((id, assets_from(id, item.assets.as_ref()?)))
        })
        .collect())
}

fn store(app: &AppHandle, id: u64, assets: &SteamAssets) {
    let Some(path) = cache_path(app, id) else { return };
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    if let Ok(json) = serde_json::to_vec(assets) {
        let _ = crate::games::game_icon::write_atomic(&path, &json);
    }
}

/// Art URLs by Steam app id, cached on disk for a week. Ids Steam can't answer are left out, and
/// a stale copy is served when Steam can't be reached.
#[tauri::command]
pub async fn steam_assets_get(app: AppHandle, app_ids: Vec<u64>) -> HashMap<u64, SteamAssets> {
    let mut ids = app_ids;
    ids.sort_unstable();
    ids.dedup();
    ids.retain(|id| *id > 0);
    ids.truncate(MAX_IDS);
    let mut out = HashMap::new();
    let mut stale = HashMap::new();
    let mut want = Vec::new();
    for id in ids {
        match cache_path(&app, id).as_ref().and_then(read_cached) {
            Some((assets, true)) => {
                out.insert(id, assets);
            }
            cached => {
                if let Some((assets, _)) = cached {
                    stale.insert(id, assets);
                }
                if !recently_missed(id) {
                    want.push(id);
                }
            }
        }
    }
    if !want.is_empty() {
        match fetch(&want).await {
            Ok(found) => {
                let missing: Vec<u64> = want.iter().copied().filter(|id| !found.contains_key(id)).collect();
                note_misses(&missing);
                for (id, assets) in found {
                    store(&app, id, &assets);
                    stale.remove(&id);
                    out.insert(id, assets);
                }
            }
            Err(e) => {
                log::warn!("[games] steam asset lookup failed: {e}");
                note_misses(&want);
            }
        }
    }
    out.extend(stale);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hashed_folder_paths_become_full_urls() {
        let raw = RawAssets {
            asset_url_format: Some("steam/apps/4001890/${FILENAME}?t=1".into()),
            library_capsule: Some("280684ff/library_capsule.jpg".into()),
            library_capsule_2x: Some("280684ff/library_capsule_2x.jpg".into()),
            community_icon: Some("abc123".into()),
            ..Default::default()
        };
        let a = assets_from(4001890, &raw);
        assert_eq!(
            a.cover,
            vec![
                format!("{ASSET_BASE}steam/apps/4001890/280684ff/library_capsule_2x.jpg?t=1"),
                format!("{ASSET_BASE}steam/apps/4001890/280684ff/library_capsule.jpg?t=1"),
            ]
        );
        assert_eq!(a.icon.as_deref(), Some(&*format!("{ICON_BASE}/4001890/abc123.jpg")));
    }

    #[test]
    fn foreign_formats_and_odd_names_are_dropped() {
        let raw = RawAssets {
            asset_url_format: Some("steam/apps/999/${FILENAME}".into()),
            library_capsule: Some("x.jpg".into()),
            ..Default::default()
        };
        assert!(assets_from(4001890, &raw).cover.is_empty());
        assert!(!safe_file("../etc"));
        assert!(!safe_file("a b.jpg"));
    }
}
