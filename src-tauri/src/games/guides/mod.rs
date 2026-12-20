//! Community guides from `ruforge.app/guides` (the ruforge-guides Worker). The webview CSP only
//! allows a few hosts, so the index, per-game files and submissions all go through here.
//! ruforge.app gets only the slug or the submitted resource. Showing a game's guides also fetches
//! each listed site's page and icon from that site (cached a week per site), and asks
//! DuckDuckGo's icon service for the host name of a site that has no icon of its own.

use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

use crate::webview_trust::{no_credentials, public_host, public_ip};

mod html;

use html::{icon_links, parse_head, Candidate, Target};

const BASE: &str = "https://ruforge.app/guides";
const CACHE_DIR: &str = "guides";
/// Matches the Worker's edge cache, so a refetch sooner would only get the same bytes.
const FRESH: Duration = Duration::from_secs(10 * 60);
/// After a failed background refresh, keep serving the stale copy as offline for this long before trying again.
const RETRY_AFTER: Duration = Duration::from_secs(60);
/// Path of the guides repo's pull requests on github.com.
const PR_PATH: [&str; 3] = ["UnboundAngel", "ruforge-guides", "pull"];

/// `https://github.com/UnboundAngel/ruforge-guides/pull/<number>`, checked on the parsed URL so
/// `..` segments cannot point it at another repo.
fn is_guides_pr(raw: &str) -> bool {
    let Ok(url) = reqwest::Url::parse(raw) else {
        return false;
    };
    if url.scheme() != "https" || url.host_str() != Some("github.com") || url.port().is_some() || !no_credentials(&url) {
        return false;
    }
    let Some(segs) = url.path_segments().map(|s| s.collect::<Vec<_>>()) else {
        return false;
    };
    segs.len() == PR_PATH.len() + 1
        && segs[..PR_PATH.len()] == PR_PATH
        && !segs[PR_PATH.len()].is_empty()
        && segs[PR_PATH.len()].bytes().all(|b| b.is_ascii_digit())
}
/// Empty ping; the page re-invokes and reads the refreshed cache.
pub const GUIDES_REFRESHED_EVENT: &str = "guides-refreshed";

fn client() -> &'static reqwest::Client {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .user_agent(concat!("RuForge/", env!("CARGO_PKG_VERSION")))
            .connect_timeout(Duration::from_secs(5))
            .timeout(Duration::from_secs(10))
            .build()
            .unwrap_or_default()
    })
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct IndexEntry {
    pub slug: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub steam_app_id: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ms_store_id: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub aliases: Vec<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct GuidesIndex {
    #[serde(default)]
    pub games: Vec<IndexEntry>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Resource {
    pub url: String,
    pub name: String,
    #[serde(default)]
    pub line: String,
    #[serde(default = "default_open")]
    pub open: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub credit: Option<String>,
}

fn default_open() -> String {
    "browser".into()
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Section {
    pub title: String,
    #[serde(default)]
    pub resources: Vec<Resource>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct GameGuides {
    pub slug: String,
    pub name: String,
    #[serde(default)]
    pub sections: Vec<Section>,
}

trait Sanitize {
    fn sanitize(self) -> Self;
}

impl Sanitize for GuidesIndex {
    fn sanitize(mut self) -> Self {
        self.games.retain(|g| valid_slug(&g.slug));
        self
    }
}

/// Cards open their url, so anything but plain https is dropped even though CI already checks it.
impl Sanitize for GameGuides {
    fn sanitize(mut self) -> Self {
        for s in &mut self.sections {
            s.resources.retain(|r| r.url.starts_with("https://") && !r.name.trim().is_empty());
            for r in &mut s.resources {
                if r.open != "glance" {
                    r.open = "browser".into();
                }
            }
        }
        self.sections.retain(|s| !s.resources.is_empty());
        self
    }
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct GuidesFetch<T> {
    pub data: T,
    /// The network failed and this is the last copy on disk.
    pub offline: bool,
    /// A stale copy was returned and a refresh is running; `guides-refreshed` fires when it ends.
    pub refreshing: bool,
    /// Unix ms when this copy was fetched.
    pub fetched_at: u64,
}

fn valid_slug(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 64
        && !s.starts_with('-')
        && !s.ends_with('-')
        && !s.contains("--")
        && s.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

fn cache_path(app: &AppHandle, key: &str) -> Option<PathBuf> {
    app.path()
        .app_cache_dir()
        .ok()
        .map(|d| d.join(CACHE_DIR).join(format!("{key}.json")))
}

fn read_cache<T: DeserializeOwned>(path: &PathBuf) -> Option<(T, SystemTime)> {
    let bytes = std::fs::read(path).ok()?;
    let data = serde_json::from_slice(&bytes).ok()?;
    let at = std::fs::metadata(path).and_then(|m| m.modified()).ok()?;
    Some((data, at))
}

fn unix_ms(t: SystemTime) -> u64 {
    t.duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

fn is_fresh(t: SystemTime) -> bool {
    SystemTime::now().duration_since(t).is_ok_and(|age| age < FRESH)
}

fn in_flight() -> &'static Mutex<HashSet<String>> {
    static SET: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    SET.get_or_init(Default::default)
}

fn failures() -> &'static Mutex<HashMap<String, Instant>> {
    static MAP: OnceLock<Mutex<HashMap<String, Instant>>> = OnceLock::new();
    MAP.get_or_init(Default::default)
}

fn recently_failed(key: &str) -> bool {
    failures()
        .lock()
        .ok()
        .and_then(|m| m.get(key).copied())
        .is_some_and(|at| at.elapsed() < RETRY_AFTER)
}

fn note_result(key: &str, ok: bool) {
    if let Ok(mut m) = failures().lock() {
        if ok {
            m.remove(key);
        } else {
            m.insert(key.to_string(), Instant::now());
        }
    }
}

/// Error codes the page maps to copy: `offline`, `not_found`, `upstream`, `bad_data`.
async fn fetch<T: DeserializeOwned + Serialize + Sanitize>(url: &str) -> Result<(T, Vec<u8>), String> {
    let res = client().get(url).send().await.map_err(|_| "offline".to_string())?;
    match res.status().as_u16() {
        200 => {}
        404 => return Err("not_found".into()),
        _ => return Err("upstream".into()),
    }
    let bytes = res.bytes().await.map_err(|_| "offline".to_string())?;
    let data: T = serde_json::from_slice::<T>(&bytes)
        .map_err(|_| "bad_data".to_string())?
        .sanitize();
    let json = serde_json::to_vec(&data).map_err(|_| "bad_data".to_string())?;
    Ok((data, json))
}

fn store(path: &Option<PathBuf>, json: &[u8]) {
    if let Some(path) = path {
        if let Some(dir) = path.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let _ = crate::games::game_icon::write_atomic(path, json);
    }
}

async fn cached_fetch<T>(app: AppHandle, key: String, url: String, force: bool) -> Result<GuidesFetch<T>, String>
where
    T: DeserializeOwned + Serialize + Sanitize + Clone + Send + 'static,
{
    let path = cache_path(&app, &key);
    let cached = path.as_ref().and_then(read_cache::<T>);

    if !force {
        if let Some((data, at)) = &cached {
            if is_fresh(*at) {
                return Ok(GuidesFetch { data: data.clone(), offline: false, refreshing: false, fetched_at: unix_ms(*at) });
            }
            if recently_failed(&key) {
                return Ok(GuidesFetch { data: data.clone(), offline: true, refreshing: false, fetched_at: unix_ms(*at) });
            }
            let started = in_flight().lock().map(|mut s| s.insert(key.clone())).unwrap_or(false);
            if started {
                let app2 = app.clone();
                let key2 = key.clone();
                tauri::async_runtime::spawn(async move {
                    let result = fetch::<T>(&url).await;
                    if let Ok((_, json)) = &result {
                        store(&cache_path(&app2, &key2), json);
                    }
                    note_result(&key2, result.is_ok());
                    if let Ok(mut s) = in_flight().lock() {
                        s.remove(&key2);
                    }
                    let _ = app2.emit(GUIDES_REFRESHED_EVENT, ());
                });
            }
            return Ok(GuidesFetch { data: data.clone(), offline: false, refreshing: true, fetched_at: unix_ms(*at) });
        }
    }

    match fetch::<T>(&url).await {
        Ok((data, json)) => {
            store(&path, &json);
            note_result(&key, true);
            Ok(GuidesFetch { data, offline: false, refreshing: false, fetched_at: unix_ms(SystemTime::now()) })
        }
        Err(e) => {
            note_result(&key, false);
            match cached {
                Some((data, at)) if e != "not_found" => {
                    Ok(GuidesFetch { data, offline: true, refreshing: false, fetched_at: unix_ms(at) })
                }
                _ => Err(e),
            }
        }
    }
}

/// Every game that has guides. Fresh for ten minutes, then served stale while it refreshes.
#[tauri::command]
pub async fn guides_index(app: AppHandle, force: Option<bool>) -> Result<GuidesFetch<GuidesIndex>, String> {
    cached_fetch(app, "index".into(), format!("{BASE}/index.json"), force.unwrap_or(false)).await
}

/// One game's sections, cached like the index.
#[tauri::command]
pub async fn guides_game(app: AppHandle, slug: String, force: Option<bool>) -> Result<GuidesFetch<GameGuides>, String> {
    if !valid_slug(&slug) {
        return Err("not_found".into());
    }
    cached_fetch(app, format!("game-{slug}"), format!("{BASE}/games/{slug}.json"), force.unwrap_or(false)).await
}

#[derive(Serialize, Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SubmitGame {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub slug: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub steam_app_id: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ms_store_id: Option<String>,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct Submission {
    pub game: SubmitGame,
    pub section: String,
    pub url: String,
    pub name: String,
    pub line: String,
    pub open: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub credit: Option<String>,
}

#[derive(Serialize, Deserialize, Debug, Default)]
pub struct SubmitResult {
    pub ok: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pr: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub slug: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub field: Option<String>,
}

fn failed(error: &str) -> SubmitResult {
    SubmitResult { ok: false, error: Some(error.into()), ..Default::default() }
}

/// Sends one suggestion. Worker errors come back as `{ok:false}`, never as a rejected promise;
/// `network` means the request never got an answer.
#[tauri::command]
pub async fn guides_submit(submission: Submission) -> Result<SubmitResult, String> {
    let res = match client()
        .post(format!("{BASE}/submit"))
        .timeout(Duration::from_secs(30))
        .json(&submission)
        .send()
        .await
    {
        Ok(r) => r,
        Err(_) => return Ok(failed("network")),
    };
    let status = res.status();
    let Ok(body) = res.json::<SubmitResult>().await else {
        return Ok(failed(if status.as_u16() == 429 { "rate_limited" } else { "upstream" }));
    };
    if body.ok {
        // The page opens this link, so it has to be a PR on the guides repo.
        if !body.pr.as_deref().is_some_and(is_guides_pr) {
            return Ok(failed("upstream"));
        }
        return Ok(body);
    }
    if body.error.is_none() {
        return Ok(failed("upstream"));
    }
    Ok(body)
}

// Site lookups for the suggest dialog and the resource cards. The URL comes from the user or the
// reviewed guides data, but every hop is still kept off loopback and private ranges.

const PAGE_CAP: usize = 512 * 1024;
const ICON_CAP: usize = 256 * 1024;
const ICON_FRESH: Duration = Duration::from_secs(7 * 24 * 3600);
const ICON_MISS_FRESH: Duration = Duration::from_secs(3600);
/// Bump when the lookup logic changes so icons (and misses) cached by an older version are refetched.
const ICON_CACHE_DIR: &str = "icons-v2";
/// Sites behind Cloudflare and similar turn away anything that does not look like a browser.
const BROWSER_UA: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const PAGE_ACCEPT: &str = "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8";
const IMAGE_ACCEPT: &str = "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8";

/// Hostname checks alone miss public names that resolve to private addresses (and DNS
/// rebinding), so every connection, redirects included, is filtered on the resolved IPs.
struct PublicOnlyResolver;

impl reqwest::dns::Resolve for PublicOnlyResolver {
    fn resolve(&self, name: reqwest::dns::Name) -> reqwest::dns::Resolving {
        Box::pin(async move {
            let addrs: Vec<std::net::SocketAddr> = tokio::net::lookup_host((name.as_str(), 0))
                .await?
                .filter(|a| public_ip(a.ip()))
                .collect();
            if addrs.is_empty() {
                return Err("host resolves only to private addresses".into());
            }
            Ok(Box::new(addrs.into_iter()) as reqwest::dns::Addrs)
        })
    }
}

fn public_https(url: &reqwest::Url) -> bool {
    url.scheme() == "https" && url.port().is_none() && no_credentials(url) && url.host_str().is_some_and(public_host)
}

fn site_client() -> &'static reqwest::Client {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .user_agent(BROWSER_UA)
            .default_headers(reqwest::header::HeaderMap::from_iter([(
                reqwest::header::ACCEPT_LANGUAGE,
                reqwest::header::HeaderValue::from_static("en-US,en;q=0.9"),
            )]))
            .dns_resolver(std::sync::Arc::new(PublicOnlyResolver))
            // A proxy resolves the host itself, which would skip the resolver above.
            .no_proxy()
            .connect_timeout(Duration::from_secs(5))
            .timeout(Duration::from_secs(8))
            .redirect(reqwest::redirect::Policy::custom(|a| {
                if a.previous().len() >= 5 || !public_https(a.url()) {
                    a.stop()
                } else {
                    a.follow()
                }
            }))
            .build()
            .unwrap_or_default()
    })
}

/// Reads at most `cap` bytes so a huge or endless page cannot stall the dialog.
/// Also returns the final URL after redirects, which relative links must resolve against.
async fn get_capped(
    url: reqwest::Url,
    cap: usize,
    accept: &'static str,
) -> Option<(reqwest::Url, reqwest::header::HeaderMap, Vec<u8>)> {
    let mut res = site_client().get(url).header(reqwest::header::ACCEPT, accept).send().await.ok()?;
    if !res.status().is_success() || !public_https(res.url()) {
        return None;
    }
    let final_url = res.url().clone();
    let headers = res.headers().clone();
    let mut out = Vec::new();
    while let Ok(Some(chunk)) = res.chunk().await {
        out.extend_from_slice(&chunk);
        if out.len() >= cap {
            out.truncate(cap);
            break;
        }
    }
    Some((final_url, headers, out))
}

#[derive(Serialize, Default, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SitePreview {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub site_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
}


/// Title, site name and description of one page, for prefilling the suggest form.
/// Errors: `invalid` (not a public https link), `unreachable`.
#[tauri::command]
pub async fn guides_site_preview(url: String) -> Result<SitePreview, String> {
    let url = reqwest::Url::parse(&url).map_err(|_| "invalid".to_string())?;
    if !public_https(&url) {
        return Err("invalid".into());
    }
    let (_, headers, bytes) = get_capped(url, PAGE_CAP, PAGE_ACCEPT).await.ok_or_else(|| "unreachable".to_string())?;
    let html_like = headers
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .is_none_or(|t| t.contains("html"));
    if !html_like {
        return Ok(SitePreview::default());
    }
    Ok(parse_head(&String::from_utf8_lossy(&bytes)))
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct SiteIcon {
    /// `data:` URL so the webview needs no extra CSP hosts; null when the site has no usable icon.
    pub icon: Option<String>,
}

fn sniff_image(bytes: &[u8], header: Option<&str>) -> Option<&'static str> {
    if bytes.starts_with(b"\x89PNG") {
        return Some("image/png");
    }
    if bytes.starts_with(&[0, 0, 1, 0]) {
        return Some("image/x-icon");
    }
    if bytes.starts_with(b"GIF8") {
        return Some("image/gif");
    }
    if bytes.starts_with(&[0xFF, 0xD8]) {
        return Some("image/jpeg");
    }
    if bytes.len() > 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some("image/webp");
    }
    let head = String::from_utf8_lossy(&bytes[..bytes.len().min(256)]).to_ascii_lowercase();
    if header.is_some_and(|h| h.contains("svg")) || head.contains("<svg") {
        return Some("image/svg+xml");
    }
    None
}

/// Pixel size of the largest image inside, so a 16px favicon does not beat a 180px touch icon.
fn image_dim(bytes: &[u8], mime: &str) -> u32 {
    match mime {
        "image/png" if bytes.len() > 24 => u32::from_be_bytes([bytes[16], bytes[17], bytes[18], bytes[19]]),
        "image/x-icon" if bytes.len() > 6 => {
            let n = u16::from_le_bytes([bytes[4], bytes[5]]) as usize;
            (0..n)
                .filter_map(|i| bytes.get(6 + i * 16).map(|&w| if w == 0 { 256 } else { w as u32 }))
                .max()
                .unwrap_or(16)
        }
        "image/svg+xml" => 1024,
        _ => 64,
    }
}


fn data_icon(uri: &str) -> Option<(u32, String)> {
    use base64::Engine;
    let (head, payload) = uri.split_once(',')?;
    if !head.contains(";base64") {
        // Raw SVG in a data URL often has unescaped `#` and quotes; re-encode so the <img> always parses it.
        if !head.contains("svg") {
            return None;
        }
        let svg: Vec<u8> = percent_encoding::percent_decode_str(payload).collect();
        return Some((1024, format!("data:image/svg+xml;base64,{}", base64::engine::general_purpose::STANDARD.encode(svg))));
    }
    let bytes = base64::engine::general_purpose::STANDARD.decode(payload.trim()).ok()?;
    let mime = sniff_image(&bytes, None)?;
    Some((image_dim(&bytes, mime), format!("data:{mime};base64,{}", payload.trim())))
}

async fn remote_icon(url: reqwest::Url) -> Option<(u32, String)> {
    use base64::Engine;
    if !public_https(&url) {
        return None;
    }
    let (_, headers, bytes) = get_capped(url, ICON_CAP, IMAGE_ACCEPT).await?;
    if bytes.len() < 32 || bytes.len() >= ICON_CAP {
        return None;
    }
    let ct = headers.get(reqwest::header::CONTENT_TYPE).and_then(|v| v.to_str().ok());
    let mime = sniff_image(&bytes, ct)?;
    Some((image_dim(&bytes, mime), format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(&bytes))))
}

/// What a browser tab would show: declared icons by size, then `/favicon.ico` beside the page and at the
/// origin, then DuckDuckGo's icon service (host only) as the last resort. Returns the icon and where it came from.
async fn fetch_icon(page: &reqwest::Url) -> Option<(String, String)> {
    let mut base = page.clone();
    let mut declared = Vec::new();
    let mut got = get_capped(page.clone(), PAGE_CAP, PAGE_ACCEPT).await;
    if got.is_none() {
        if let Ok(origin) = page.join("/") {
            got = get_capped(origin, PAGE_CAP, PAGE_ACCEPT).await;
        }
    }
    if let Some((final_url, _, bytes)) = got {
        declared = icon_links(&String::from_utf8_lossy(&bytes), &final_url);
        base = final_url;
    }
    declared.sort_by_key(|c| std::cmp::Reverse(c.score));
    let (masks, mut ordered): (Vec<_>, Vec<_>) = declared.into_iter().partition(|c| c.mask);
    for p in ["favicon.ico", "/favicon.ico"] {
        if let Ok(u) = base.join(p) {
            ordered.push(Candidate { target: Target::Url(u), score: 16, mask: false });
        }
    }
    ordered.extend(masks);

    let mut seen = HashSet::new();
    let mut best: Option<(u32, String, String)> = None;
    for c in ordered {
        let key = match &c.target {
            Target::Url(u) => u.to_string(),
            Target::Data(d) => d.chars().take(60).collect(),
        };
        if !seen.insert(key.clone()) || seen.len() > 6 {
            continue;
        }
        let found = match c.target {
            Target::Url(u) => remote_icon(u).await,
            Target::Data(d) => data_icon(&d),
        };
        if let Some((dim, uri)) = found {
            if best.as_ref().is_none_or(|(d, _, _)| dim > *d) {
                best = Some((dim, uri, key));
            }
            if dim >= 48 {
                break;
            }
        }
    }
    if let Some((_, uri, key)) = best {
        return Some((uri, key));
    }
    let host = base.host_str()?;
    let ddg = reqwest::Url::parse(&format!("https://icons.duckduckgo.com/ip3/{host}.ico")).ok()?;
    let key = ddg.to_string();
    remote_icon(ddg).await.map(|(_, uri)| (uri, key))
}

/// Per host, except shared project hosts where each first path segment is its own site.
fn icon_cache_key(url: &reqwest::Url) -> String {
    let host = url.host_str().unwrap_or_default().to_ascii_lowercase();
    let mut key = host.clone();
    if host.ends_with(".github.io") || host.ends_with(".gitlab.io") {
        if let Some(seg) = url.path_segments().and_then(|mut s| s.next()).filter(|s| !s.is_empty()) {
            key = format!("{host}_{}", seg.to_ascii_lowercase());
        }
    }
    key.chars().map(|c| if c.is_ascii_alphanumeric() || c == '.' || c == '-' { c } else { '_' }).collect()
}

/// The site's own icon, fetched once per site and cached for a week (a miss for an hour).
#[tauri::command]
pub async fn guides_site_icon(app: AppHandle, url: String) -> Result<SiteIcon, String> {
    let url = reqwest::Url::parse(&url).map_err(|_| "invalid".to_string())?;
    if !public_https(&url) {
        return Err("invalid".into());
    }
    let path = cache_path(&app, &format!("{ICON_CACHE_DIR}/{}", icon_cache_key(&url)));
    if let Some((cached, at)) = path.as_ref().and_then(read_cache::<SiteIcon>) {
        let ttl = if cached.icon.is_some() { ICON_FRESH } else { ICON_MISS_FRESH };
        if SystemTime::now().duration_since(at).is_ok_and(|age| age < ttl) {
            return Ok(cached);
        }
    }
    let found = SiteIcon { icon: fetch_icon(&url).await.map(|(icon, _)| icon) };
    if let Ok(json) = serde_json::to_vec(&found) {
        store(&path, &json);
    }
    Ok(found)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pr_links_must_be_guides_pull_requests() {
        assert!(is_guides_pr("https://github.com/UnboundAngel/ruforge-guides/pull/42"));
        for raw in [
            "https://github.com/UnboundAngel/ruforge-guides/pull/../../../attacker/x",
            "https://github.com/UnboundAngel/ruforge-guides/pull/42/files",
            "https://github.com/UnboundAngel/ruforge-guides/pull/",
            "https://github.com/UnboundAngel/ruforge-guides/pull/4x",
            "http://github.com/UnboundAngel/ruforge-guides/pull/42",
            "https://github.com.evil.io/UnboundAngel/ruforge-guides/pull/42",
            "https://:pw@github.com/UnboundAngel/ruforge-guides/pull/42",
        ] {
            assert!(!is_guides_pr(raw), "{raw}");
        }
    }

    #[test]
    fn site_lookups_refuse_credentials() {
        assert!(public_https(&reqwest::Url::parse("https://minecraft.wiki/").unwrap()));
        assert!(!public_https(&reqwest::Url::parse("https://:pw@minecraft.wiki/").unwrap()));
        assert!(!public_https(&reqwest::Url::parse("https://u@minecraft.wiki/").unwrap()));
    }

    /// Network check: `cargo test -- --ignored --nocapture site_icons`.
    #[tokio::test]
    #[ignore]
    async fn site_icons() {
        for u in [
            "https://minecraft.wiki",
            "https://www.digminecraft.com",
            "https://unboundangel.github.io/Craftendium/",
            "https://www.chunkbase.com",
            "https://modrinth.com",
            "https://mcstacker.net",
        ] {
            let r = fetch_icon(&reqwest::Url::parse(u).unwrap()).await;
            println!("{u} -> {:?}", r.map(|(i, src)| (i.len(), src)));
        }
    }
}
