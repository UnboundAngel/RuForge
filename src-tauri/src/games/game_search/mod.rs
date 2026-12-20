//! Game lookup and store pages from the public Steam store API and the Microsoft Store catalog.
//! Only the typed query or the store id leaves the machine.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

mod xbox;

use xbox::{xbox_details_from, xbox_image, XboxProduct, XboxProducts, XboxSuggest, XBOX_COVER};

const DETAILS_DIR: &str = "game-details";
const DETAILS_FRESH: Duration = Duration::from_secs(7 * 24 * 60 * 60);

/// Store replies run to tens of KB; this only stops a broken or hostile reply from filling memory.
const STORE_MAX_BYTES: usize = 4 * 1024 * 1024;
/// Games home opens a card per game at once; more than a few in flight just earns a 429.
const STORE_CONCURRENCY: usize = 3;
const STORE_BUSY: &str = "the store is limiting lookups right now";

pub(crate) fn store_client() -> &'static reqwest::Client {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(5))
            .timeout(Duration::from_secs(10))
            .build()
            .unwrap_or_default()
    })
}

#[derive(Clone, Copy)]
pub(crate) enum Store {
    Steam,
    Xbox,
}

struct Gate {
    permits: tokio::sync::Semaphore,
    until: Mutex<Option<Instant>>,
}

impl Gate {
    fn backed_off(&self) -> bool {
        self.until
            .lock()
            .ok()
            .and_then(|u| *u)
            .is_some_and(|t| Instant::now() < t)
    }

    fn back_off(&self, wait: Duration) {
        if let Ok(mut until) = self.until.lock() {
            let t = Instant::now() + wait;
            if until.is_none_or(|old| old < t) {
                *until = Some(t);
            }
        }
    }
}

fn gate(store: Store) -> &'static Gate {
    static STEAM: OnceLock<Gate> = OnceLock::new();
    static XBOX: OnceLock<Gate> = OnceLock::new();
    let cell = match store {
        Store::Steam => &STEAM,
        Store::Xbox => &XBOX,
    };
    cell.get_or_init(|| Gate {
        permits: tokio::sync::Semaphore::new(STORE_CONCURRENCY),
        until: Mutex::new(None),
    })
}

/// `Retry-After` as seconds or an HTTP date, kept between 5 seconds and 10 minutes.
fn retry_after(value: Option<&str>, now: i64) -> Duration {
    let secs = value
        .map(str::trim)
        .and_then(|v| {
            v.parse::<i64>()
                .ok()
                .or_else(|| chrono::DateTime::parse_from_rfc2822(v).ok().map(|t| t.timestamp() - now))
        })
        .unwrap_or(60);
    Duration::from_secs(secs.clamp(5, 600) as u64)
}

/// Every store request goes through here: a few at a time per store, none while the store has
/// asked us to wait, and a capped body.
pub(crate) async fn store_json<T: serde::de::DeserializeOwned>(store: Store, req: reqwest::RequestBuilder) -> Result<T, String> {
    let gate = gate(store);
    if gate.backed_off() {
        return Err(STORE_BUSY.into());
    }
    let _permit = gate.permits.acquire().await.map_err(|e| e.to_string())?;
    if gate.backed_off() {
        return Err(STORE_BUSY.into());
    }
    let res = req.send().await.map_err(|e| e.to_string())?;
    let status = res.status();
    if status == reqwest::StatusCode::TOO_MANY_REQUESTS || status == reqwest::StatusCode::SERVICE_UNAVAILABLE {
        let header = res.headers().get(reqwest::header::RETRY_AFTER).and_then(|v| v.to_str().ok());
        gate.back_off(retry_after(header, chrono::Utc::now().timestamp()));
        return Err(STORE_BUSY.into());
    }
    let mut res = res.error_for_status().map_err(|e| e.to_string())?;
    if res.content_length().is_some_and(|n| n > STORE_MAX_BYTES as u64) {
        return Err("store reply too large".into());
    }
    let mut body = Vec::new();
    while let Some(chunk) = res.chunk().await.map_err(|e| e.to_string())? {
        if body.len() + chunk.len() > STORE_MAX_BYTES {
            return Err("store reply too large".into());
        }
        body.extend_from_slice(&chunk);
    }
    serde_json::from_slice(&body).map_err(|e| e.to_string())
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct GameSearchHit {
    pub steam_app_id: Option<u64>,
    pub xbox_product_id: Option<String>,
    pub name: String,
    /// Steam: the wide store capsule (231x87). Microsoft Store: the 2:3 poster.
    pub image: Option<String>,
}

#[derive(Deserialize)]
struct StoreSearch {
    #[serde(default)]
    items: Vec<StoreItem>,
}

#[derive(Deserialize)]
struct StoreItem {
    #[serde(rename = "type", default)]
    kind: String,
    id: u64,
    name: String,
    tiny_image: Option<String>,
}

/// Steam first, then Microsoft Store games Steam doesn't carry (Minecraft, Game Pass titles).
#[tauri::command]
pub async fn game_search(query: String) -> Result<Vec<GameSearchHit>, String> {
    let query = query.trim();
    if query.is_empty() {
        return Ok(Vec::new());
    }
    let query: String = query.chars().take(100).collect();
    let key = query.to_lowercase();
    let cached = cached_search(&key);
    if let Some((hits, true)) = &cached {
        return Ok(hits.clone());
    }
    let (steam, xbox) = futures_util::join!(steam_search(&query), xbox_search(&query));
    if steam.is_err() || xbox.is_err() {
        if let Some((hits, _)) = cached {
            return Ok(hits);
        }
    }
    if let (Err(e), Err(_)) = (&steam, &xbox) {
        return Err(e.clone());
    }
    let complete = steam.is_ok() && xbox.is_ok();
    let mut hits = steam.unwrap_or_default();
    let mut seen: std::collections::HashSet<String> = hits.iter().map(|h| squash(&h.name)).collect();
    for hit in xbox.unwrap_or_default() {
        if seen.insert(squash(&hit.name)) {
            hits.push(hit);
        }
    }
    if complete {
        remember_search(key, &hits);
    }
    Ok(hits)
}

const SEARCH_FRESH: Duration = Duration::from_secs(10 * 60);
const SEARCH_KEEP: usize = 100;

/// Typing retries the same prefixes, and a stale answer beats an empty one while a store is
/// limiting us.
fn search_cache() -> &'static Mutex<HashMap<String, (Instant, Vec<GameSearchHit>)>> {
    static CACHE: OnceLock<Mutex<HashMap<String, (Instant, Vec<GameSearchHit>)>>> = OnceLock::new();
    CACHE.get_or_init(Default::default)
}

fn cached_search(key: &str) -> Option<(Vec<GameSearchHit>, bool)> {
    let cache = search_cache().lock().ok()?;
    let (at, hits) = cache.get(key)?;
    Some((hits.clone(), at.elapsed() < SEARCH_FRESH))
}

fn remember_search(key: String, hits: &[GameSearchHit]) {
    let Ok(mut cache) = search_cache().lock() else {
        return;
    };
    if cache.len() >= SEARCH_KEEP && !cache.contains_key(&key) {
        if let Some(oldest) = cache.iter().min_by_key(|(_, (at, _))| *at).map(|(k, _)| k.clone()) {
            cache.remove(&oldest);
        }
    }
    cache.insert(key, (Instant::now(), hits.to_vec()));
}

fn squash(s: &str) -> String {
    s.chars()
        .filter(|c| c.is_alphanumeric())
        .flat_map(char::to_lowercase)
        .collect()
}

async fn steam_search(query: &str) -> Result<Vec<GameSearchHit>, String> {
    let res: StoreSearch = store_json(
        Store::Steam,
        store_client()
            .get("https://store.steampowered.com/api/storesearch/")
            .query(&[("term", query), ("l", "english"), ("cc", "US")]),
    )
    .await?;
    Ok(res
        .items
        .into_iter()
        .filter(|i| i.kind == "app")
        .map(|i| GameSearchHit {
            steam_app_id: Some(i.id),
            xbox_product_id: None,
            name: i.name,
            image: i.tiny_image.filter(|u| u.starts_with("https://")),
        })
        .collect())
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct GameScreenshot {
    pub thumb: String,
    pub full: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct GameDetails {
    pub steam_app_id: Option<u64>,
    pub xbox_product_id: Option<String>,
    /// Store art for games without Steam's predictable asset URLs.
    pub cover: Option<String>,
    pub hero: Option<String>,
    pub store_url: Option<String>,
    /// Microsoft Store average out of 5 and how many ratings it's from.
    pub rating: Option<f32>,
    pub rating_count: Option<u64>,
    pub package_family: Option<String>,
    pub name: String,
    pub description: String,
    pub genres: Vec<String>,
    pub features: Vec<String>,
    pub developers: Vec<String>,
    pub publishers: Vec<String>,
    pub release_date: Option<String>,
    pub website: Option<String>,
    pub header: Option<String>,
    pub screenshots: Vec<GameScreenshot>,
    pub platforms: Vec<String>,
    pub recommendations: Option<u64>,
    pub metacritic: Option<u32>,
}

#[derive(Deserialize)]
struct AppDetailsEnvelope {
    success: bool,
    data: Option<AppData>,
}

#[derive(Deserialize)]
struct Described {
    description: String,
}

#[derive(Deserialize)]
struct AppData {
    name: String,
    #[serde(default)]
    short_description: String,
    #[serde(default)]
    genres: Vec<Described>,
    #[serde(default)]
    categories: Vec<Described>,
    #[serde(default)]
    developers: Vec<String>,
    #[serde(default)]
    publishers: Vec<String>,
    release_date: Option<ReleaseDate>,
    website: Option<String>,
    header_image: Option<String>,
    #[serde(default)]
    screenshots: Vec<RawScreenshot>,
    platforms: Option<Platforms>,
    recommendations: Option<Total>,
    metacritic: Option<Metacritic>,
}

#[derive(Deserialize)]
struct ReleaseDate {
    #[serde(default)]
    date: String,
}

#[derive(Deserialize)]
struct RawScreenshot {
    path_thumbnail: String,
    path_full: String,
}

#[derive(Deserialize, Default)]
struct Platforms {
    #[serde(default)]
    windows: bool,
    #[serde(default)]
    mac: bool,
    #[serde(default)]
    linux: bool,
}

#[derive(Deserialize)]
struct Total {
    total: u64,
}

#[derive(Deserialize)]
struct Metacritic {
    score: u32,
}

/// Steam's short description is HTML-escaped text that sometimes carries tags.
fn plain_text(html: &str) -> String {
    let mut out = String::with_capacity(html.len());
    let mut in_tag = false;
    for c in html.chars() {
        match c {
            '<' => in_tag = true,
            '>' if in_tag => in_tag = false,
            _ if !in_tag => out.push(c),
            _ => {}
        }
    }
    let out = out
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&apos;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&nbsp;", " ")
        .replace("&amp;", "&");
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn https_only(url: Option<String>) -> Option<String> {
    url.filter(|u| u.starts_with("https://"))
}

const SHOWN_FEATURES: &[&str] = &[
    "Single-player",
    "Multi-player",
    "Online Co-op",
    "Shared/Split Screen Co-op",
    "PvP",
    "Cross-Platform Multiplayer",
    "Full controller support",
];

fn details_from(app_id: u64, d: AppData) -> GameDetails {
    let platforms = d.platforms.unwrap_or_default();
    GameDetails {
        steam_app_id: Some(app_id),
        xbox_product_id: None,
        cover: None,
        hero: None,
        store_url: None,
        rating: None,
        rating_count: None,
        package_family: None,
        name: d.name,
        description: plain_text(&d.short_description),
        genres: d.genres.into_iter().map(|g| g.description).collect(),
        features: d
            .categories
            .into_iter()
            .map(|c| c.description)
            .filter(|c| SHOWN_FEATURES.contains(&c.as_str()))
            .collect(),
        developers: d.developers,
        publishers: d.publishers,
        release_date: d.release_date.map(|r| r.date).filter(|s| !s.trim().is_empty()),
        website: https_only(d.website),
        header: https_only(d.header_image),
        screenshots: d
            .screenshots
            .into_iter()
            .filter(|s| s.path_thumbnail.starts_with("https://") && s.path_full.starts_with("https://"))
            .take(16)
            .map(|s| GameScreenshot {
                thumb: s.path_thumbnail,
                full: s.path_full,
            })
            .collect(),
        platforms: [
            (platforms.windows, "Windows"),
            (platforms.mac, "macOS"),
            (platforms.linux, "Linux"),
        ]
        .into_iter()
        .filter(|(on, _)| *on)
        .map(|(_, name)| name.to_string())
        .collect(),
        recommendations: d.recommendations.map(|r| r.total),
        metacritic: d.metacritic.map(|m| m.score),
    }
}

fn details_path(app: &AppHandle, key: &str) -> Option<PathBuf> {
    app.path()
        .app_cache_dir()
        .ok()
        .map(|d| d.join(DETAILS_DIR).join(format!("{key}.json")))
}

fn read_cached(path: &PathBuf) -> Option<(GameDetails, bool)> {
    let bytes = std::fs::read(path).ok()?;
    let details = serde_json::from_slice(&bytes).ok()?;
    let fresh = std::fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| SystemTime::now().duration_since(t).ok())
        .is_some_and(|age| age < DETAILS_FRESH);
    Some((details, fresh))
}

async fn fetch_details(app_id: u64) -> Result<GameDetails, String> {
    let mut res: std::collections::HashMap<String, AppDetailsEnvelope> = store_json(
        Store::Steam,
        store_client().get("https://store.steampowered.com/api/appdetails").query(&[
            ("appids", app_id.to_string()),
            ("l", "english".into()),
            ("cc", "US".into()),
        ]),
    )
    .await?;
    let env = res
        .remove(&app_id.to_string())
        .ok_or("steam returned no entry")?;
    match (env.success, env.data) {
        (true, Some(data)) => Ok(details_from(app_id, data)),
        _ => Err(NO_STEAM_PAGE.into()),
    }
}

/// Store page for a Steam game, cached on disk for a week. A stale copy is served when Steam
/// can't be reached.
#[tauri::command]
pub async fn game_details(app: AppHandle, steam_app_id: u64) -> Result<GameDetails, String> {
    cached_details(&app, &steam_app_id.to_string(), fetch_details(steam_app_id)).await
}

/// Microsoft Store page, cached the same way as Steam's.
#[tauri::command]
pub async fn game_details_xbox(app: AppHandle, product_id: String) -> Result<GameDetails, String> {
    if !valid_xbox_id(&product_id) {
        return Err("not a Microsoft Store product id".into());
    }
    let key = format!("xbox-{product_id}");
    cached_details(&app, &key, fetch_xbox_details(&product_id)).await
}

async fn cached_details(
    app: &AppHandle,
    key: &str,
    fetch: impl std::future::Future<Output = Result<GameDetails, String>>,
) -> Result<GameDetails, String> {
    let path = details_path(app, key);
    let cached = path.as_ref().and_then(read_cached);
    if let Some((details, true)) = &cached {
        return Ok(details.clone());
    }
    if let Some(e) = recent_failure(key) {
        return cached.map(|(d, _)| d).ok_or(e);
    }
    match fetch.await {
        Ok(details) => {
            if let Some(path) = &path {
                if let Some(dir) = path.parent() {
                    let _ = std::fs::create_dir_all(dir);
                    prune_old(dir);
                }
                if let Ok(json) = serde_json::to_vec(&details) {
                    let _ = crate::games::game_icon::write_atomic(path, &json);
                }
            }
            Ok(details)
        }
        Err(e) => {
            note_failure(key, &e);
            cached.map(|(d, _)| d).ok_or(e)
        }
    }
}

const NO_STEAM_PAGE: &str = "steam has no page for that game";
const NO_XBOX_PAGE: &str = "the Microsoft Store has no page for that game";
const DELISTED_TTL: Duration = Duration::from_secs(60 * 60);
const FAILED_TTL: Duration = Duration::from_secs(60);
/// Games nobody opened for this long drop out of the details cache.
const DETAILS_KEEP: Duration = Duration::from_secs(60 * 24 * 60 * 60);

/// Keys a lookup just failed for, so reopening the game (or Games home rerendering) does not
/// refetch: an hour for "no such page", a minute for anything else.
fn failures() -> &'static Mutex<HashMap<String, (Instant, Duration, String)>> {
    static FAILURES: OnceLock<Mutex<HashMap<String, (Instant, Duration, String)>>> = OnceLock::new();
    FAILURES.get_or_init(Default::default)
}

fn recent_failure(key: &str) -> Option<String> {
    let m = failures().lock().ok()?;
    let (at, ttl, e) = m.get(key)?;
    (at.elapsed() < *ttl).then(|| e.clone())
}

fn note_failure(key: &str, e: &str) {
    let ttl = if e == NO_STEAM_PAGE || e == NO_XBOX_PAGE { DELISTED_TTL } else { FAILED_TTL };
    if let Ok(mut m) = failures().lock() {
        m.retain(|_, (at, ttl, _)| at.elapsed() < *ttl);
        m.insert(key.to_string(), (Instant::now(), ttl, e.to_string()));
    }
}

/// Keeps the details cache from growing for games that were removed or are never opened again.
fn prune_old(dir: &std::path::Path) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let stale = entry
            .metadata()
            .and_then(|m| m.modified())
            .ok()
            .and_then(|t| SystemTime::now().duration_since(t).ok())
            .is_some_and(|age| age > DETAILS_KEEP);
        if stale {
            let _ = std::fs::remove_file(entry.path());
        }
    }
}

// Microsoft Store catalog: public and keyless, the same one the Store and Xbox apps read.

const XBOX_CATALOG: &str = "https://displaycatalog.mp.microsoft.com/v7.0";
const XBOX_SEARCH_LIMIT: usize = 6;
const XBOX_SUGGEST_FETCH: usize = 12;

/// Store ids are 12 uppercase letters and digits, and they end up in cache file names.
fn valid_xbox_id(id: &str) -> bool {
    id.len() == 12 && id.chars().all(|c| c.is_ascii_uppercase() || c.is_ascii_digit())
}


async fn xbox_products(ids: &[String]) -> Result<Vec<XboxProduct>, String> {
    let res: XboxProducts = store_json(
        Store::Xbox,
        store_client().get(format!("{XBOX_CATALOG}/products")).query(&[
            ("bigIds", ids.join(",").as_str()),
            ("market", "US"),
            ("languages", "en-us"),
        ]),
    )
    .await?;
    Ok(res.products)
}

async fn fetch_xbox_details(product_id: &str) -> Result<GameDetails, String> {
    xbox_products(&[product_id.to_string()])
        .await?
        .into_iter()
        .find(|p| p.product_id == product_id)
        .and_then(xbox_details_from)
        .ok_or_else(|| NO_XBOX_PAGE.into())
}

async fn xbox_search(query: &str) -> Result<Vec<GameSearchHit>, String> {
    let res: XboxSuggest = store_json(
        Store::Xbox,
        store_client().get(format!("{XBOX_CATALOG}/productFamilies/autosuggest")).query(&[
            ("market", "US"),
            ("languages", "en-us"),
            ("query", query),
            ("productFamilyNames", "Games"),
        ]),
    )
    .await?;
    let mut ids: Vec<String> = Vec::new();
    for p in res.results.into_iter().flat_map(|g| g.products) {
        if p.kind == "Game" && valid_xbox_id(&p.product_id) && !ids.contains(&p.product_id) {
            ids.push(p.product_id);
        }
    }
    ids.truncate(XBOX_SUGGEST_FETCH);
    if ids.is_empty() {
        return Ok(Vec::new());
    }
    let products = xbox_products(&ids).await?;
    let mut hits: Vec<GameSearchHit> = ids
        .iter()
        .filter_map(|id| products.iter().find(|p| &p.product_id == id))
        .filter(|p| p.product_type == "Game")
        .filter_map(|p| {
            let l = p.localized_properties.first()?;
            Some(GameSearchHit {
                steam_app_id: None,
                xbox_product_id: Some(p.product_id.clone()),
                name: l.product_title.trim().to_string(),
                image: xbox_image(&l.images, XBOX_COVER, 400),
            })
        })
        .collect();
    // Suggestions favor spin-offs and deluxe editions, so the base game can sit far down.
    let q = squash(query);
    hits.sort_by_key(|h| {
        let name = squash(&h.name);
        (name != q, !name.starts_with(&q), name.len())
    });
    hits.truncate(XBOX_SEARCH_LIMIT);
    Ok(hits)
}
