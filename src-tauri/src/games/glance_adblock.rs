//! Ad blocking for the glance viewer. By default requests to hosts on Peter Lowe's public
//! ad-server list are refused. uBlock Origin Lite replaces that once the user installs it from
//! Settings; it is downloaded from its GitHub releases, never bundled.

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::RwLock;
use std::time::{Duration, SystemTime};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

const LIST_URL: &str =
    "https://pgl.yoyo.org/adservers/serverlist.php?hostformat=nohtml&showintro=0&mimetype=plaintext";
const LIST_FILE: &str = "adservers.txt";
const LIST_MAX_AGE: Duration = Duration::from_secs(7 * 24 * 60 * 60);
/// A response this small is an error page, not the list.
const LIST_MIN_HOSTS: usize = 500;
/// The real list is well under 200 KB.
const LIST_MAX_BYTES: usize = 4 * 1024 * 1024;

const UBOL_RELEASE_API: &str = "https://api.github.com/repos/uBlockOrigin/uBOL-home/releases/latest";
/// Path segments every release asset URL starts with, after `github.com`.
const UBOL_DOWNLOAD_PATH: [&str; 4] = ["uBlockOrigin", "uBOL-home", "releases", "download"];
const UBOL_FILE: &str = "ubol.json";
const UBOL_MAX_BYTES: usize = 64 * 1024 * 1024;
/// Unpacked, the extension is a few MB in a few hundred files; past these the archive is hostile.
const UBOL_MAX_UNPACKED: u64 = 256 * 1024 * 1024;
const UBOL_MAX_ENTRIES: usize = 5_000;

static BLOCKED: RwLock<Option<HashSet<String>>> = RwLock::new(None);
static REFRESHING: AtomicBool = AtomicBool::new(false);

pub fn glance_dir(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("glance"))
}

/// Errors instead of falling back to a default client, which would drop `https_only`.
fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent(concat!("RuForge/", env!("CARGO_PKG_VERSION")))
        .https_only(true)
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| e.to_string())
}

/// The body, refused once it passes `cap` bytes.
async fn read_capped(mut res: reqwest::Response, cap: usize) -> Result<Vec<u8>, String> {
    if res.content_length().is_some_and(|n| n > cap as u64) {
        return Err("download too large".into());
    }
    let mut out = Vec::new();
    while let Some(chunk) = res.chunk().await.map_err(|e| e.to_string())? {
        if out.len() + chunk.len() > cap {
            return Err("download too large".into());
        }
        out.extend_from_slice(&chunk);
    }
    Ok(out)
}

/// True when `host` or any parent domain of it is on the list.
pub fn is_blocked(host: &str) -> bool {
    let Ok(guard) = BLOCKED.read() else {
        return false;
    };
    let Some(set) = guard.as_ref() else {
        return false;
    };
    let host = host.trim_end_matches('.').to_ascii_lowercase();
    let mut rest = host.as_str();
    loop {
        if set.contains(rest) {
            return true;
        }
        match rest.find('.') {
            Some(i) => rest = &rest[i + 1..],
            None => return false,
        }
    }
}

fn parse_list(text: &str) -> HashSet<String> {
    text.lines()
        .map(|l| l.trim().to_ascii_lowercase())
        .filter(|l| {
            !l.is_empty()
                && l.contains('.')
                && l.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-')
        })
        .collect()
}

fn set_blocked(hosts: HashSet<String>) {
    if let Ok(mut guard) = BLOCKED.write() {
        *guard = Some(hosts);
    }
}

/// Loads the saved list and refreshes it in the background once it is a week old.
pub fn ensure_blocklist(app: &AppHandle) {
    let Ok(dir) = glance_dir(app) else {
        return;
    };
    let path = dir.join(LIST_FILE);
    let loaded = BLOCKED.read().map(|g| g.is_some()).unwrap_or(false);
    if !loaded {
        if let Ok(text) = std::fs::read_to_string(&path) {
            set_blocked(parse_list(&text));
        }
    }
    let stale = std::fs::metadata(&path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| SystemTime::now().duration_since(t).ok())
        .is_none_or(|age| age > LIST_MAX_AGE);
    if !stale || REFRESHING.swap(true, Ordering::SeqCst) {
        return;
    }
    tauri::async_runtime::spawn(async move {
        match fetch_list().await {
            Ok(text) => {
                let hosts = parse_list(&text);
                if hosts.len() >= LIST_MIN_HOSTS {
                    let _ = std::fs::create_dir_all(&dir);
                    let _ = std::fs::write(&path, &text);
                    set_blocked(hosts);
                }
            }
            Err(e) => log::warn!("[glance] ad server list refresh failed: {e}"),
        }
        REFRESHING.store(false, Ordering::SeqCst);
    });
}

async fn fetch_list() -> Result<String, String> {
    let res = client()?.get(LIST_URL).send().await.map_err(|e| e.to_string())?;
    if !res.status().is_success() {
        return Err(format!("HTTP {}", res.status()));
    }
    let bytes = read_capped(res, LIST_MAX_BYTES).await?;
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

#[derive(Serialize, Deserialize)]
struct UbolRecord {
    version: String,
}

fn ubol_root(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(glance_dir(app)?.join("extensions"))
}

/// The folder handed to WebView2 for one installed version; it loads every extension inside it.
pub fn ubol_extensions_dir(app: &AppHandle, version: &str) -> Result<PathBuf, String> {
    Ok(ubol_root(app)?.join(version))
}

/// The installed uBlock Origin Lite version, if its files are still on disk.
pub fn installed_ubol(app: &AppHandle) -> Option<String> {
    let raw = std::fs::read_to_string(glance_dir(app).ok()?.join(UBOL_FILE)).ok()?;
    let record: UbolRecord = serde_json::from_str(&raw).ok().filter(|r: &UbolRecord| valid_version(&r.version))?;
    let manifest = ubol_extensions_dir(app, &record.version).ok()?.join("ubol").join("manifest.json");
    manifest.is_file().then_some(record.version)
}

/// The version names a folder, so only `1` to `1.2.3.4` style numbers pass: no `.` or `..`.
fn valid_version(v: &str) -> bool {
    let parts: Vec<&str> = v.split('.').collect();
    v.len() <= 32
        && parts.len() <= 4
        && parts.iter().all(|p| !p.is_empty() && p.len() <= 10 && p.bytes().all(|b| b.is_ascii_digit()))
}

/// `https://github.com/uBlockOrigin/uBOL-home/releases/download/<tag>/<file>`, checked on the
/// parsed URL so `..` segments cannot walk out of the repo.
fn valid_asset_url(raw: &str) -> Option<reqwest::Url> {
    let url = reqwest::Url::parse(raw).ok()?;
    if url.scheme() != "https"
        || url.host_str() != Some("github.com")
        || url.port().is_some()
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return None;
    }
    let segs: Vec<&str> = url.path_segments()?.collect();
    let ok = segs.len() == UBOL_DOWNLOAD_PATH.len() + 2
        && segs[..UBOL_DOWNLOAD_PATH.len()] == UBOL_DOWNLOAD_PATH
        && segs[UBOL_DOWNLOAD_PATH.len()..].iter().all(|s| !s.is_empty());
    ok.then_some(url)
}

/// GitHub's `sha256:<hex>` asset digest.
fn digest_matches(digest: &str, bytes: &[u8]) -> bool {
    use sha2::{Digest, Sha256};
    let Some(want) = digest.strip_prefix("sha256:") else {
        return false;
    };
    format!("{:x}", Sha256::digest(bytes)).eq_ignore_ascii_case(want)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AdblockStatus {
    pub installed: Option<String>,
}

#[tauri::command]
pub fn glance_adblock_status(app: AppHandle) -> AdblockStatus {
    AdblockStatus { installed: installed_ubol(&app) }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AdblockInstall {
    pub version: String,
    pub changed: bool,
}

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    assets: Vec<Asset>,
}

#[derive(Deserialize)]
struct Asset {
    name: String,
    browser_download_url: String,
    #[serde(default)]
    digest: Option<String>,
}

/// Installs the latest uBlock Origin Lite, or does nothing when it is already current.
#[tauri::command]
pub async fn glance_adblock_install(app: AppHandle) -> Result<AdblockInstall, String> {
    let http = client()?;
    let release: Release = http
        .get(UBOL_RELEASE_API)
        .header(reqwest::header::ACCEPT, "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| e.to_string())?
        .error_for_status()
        .map_err(|e| e.to_string())?
        .json()
        .await
        .map_err(|e| e.to_string())?;
    let version = release.tag_name.trim().to_string();
    if !valid_version(&version) {
        return Err("unexpected release".into());
    }
    if installed_ubol(&app).as_deref() == Some(version.as_str()) {
        return Ok(AdblockInstall { version, changed: false });
    }
    let (asset, url) = release
        .assets
        .iter()
        .filter(|a| a.name.ends_with(".chromium.zip"))
        .find_map(|a| valid_asset_url(&a.browser_download_url).map(|u| (a, u)))
        .ok_or_else(|| "no Chromium build in the release".to_string())?;
    // The checksum is the only integrity check on code that runs in every Glance page.
    let digest = asset.digest.as_deref().ok_or_else(|| "GitHub sent no checksum to verify the download".to_string())?;
    let res = http.get(url).send().await.map_err(|e| e.to_string())?.error_for_status().map_err(|e| e.to_string())?;
    let bytes = read_capped(res, UBOL_MAX_BYTES).await?;
    if !digest_matches(digest, &bytes) {
        return Err("the download does not match its checksum".into());
    }

    let root = ubol_root(&app)?;
    let staging = root.join(format!("{version}.partial"));
    let _ = std::fs::remove_dir_all(&staging);
    let placed = stage(&app, bytes, &staging, &version).await;
    let _ = std::fs::remove_dir_all(&staging);
    placed?;

    crate::games::glance::retire(&app).await;
    let record = serde_json::to_string(&UbolRecord { version: version.clone() }).map_err(|e| e.to_string())?;
    std::fs::write(glance_dir(&app)?.join(UBOL_FILE), record).map_err(|e| e.to_string())?;
    remove_other_versions(&root, &version);
    Ok(AdblockInstall { version, changed: true })
}

/// Back to the built-in list. The old profile keeps the extension, so glance moves to a fresh one.
#[tauri::command]
pub async fn glance_adblock_remove(app: AppHandle) -> Result<(), String> {
    crate::games::glance::retire(&app).await;
    let path = glance_dir(&app)?.join(UBOL_FILE);
    if path.exists() {
        std::fs::remove_file(&path).map_err(|e| e.to_string())?;
    }
    if let Ok(root) = ubol_root(&app) {
        remove_other_versions(&root, "");
    }
    Ok(())
}

/// Best effort: a profile still open in WebView2 keeps its files locked until the next launch.
fn remove_other_versions(root: &Path, keep: &str) {
    let Ok(entries) = std::fs::read_dir(root) else {
        return;
    };
    for entry in entries.flatten() {
        if entry.file_name().to_string_lossy() != keep {
            let _ = std::fs::remove_dir_all(entry.path());
        }
    }
}

/// Unpacks into `staging` and moves the extension into its version folder.
async fn stage(app: &AppHandle, bytes: Vec<u8>, staging: &Path, version: &str) -> Result<(), String> {
    let extract = {
        let staging = staging.to_path_buf();
        tauri::async_runtime::spawn_blocking(move || unzip(&bytes, &staging))
    };
    extract.await.map_err(|e| e.to_string())??;
    let unpacked = manifest_dir(staging).ok_or_else(|| "the download has no manifest.json".to_string())?;

    let target = ubol_extensions_dir(app, version)?;
    let _ = std::fs::remove_dir_all(&target);
    std::fs::create_dir_all(&target).map_err(|e| e.to_string())?;
    std::fs::rename(&unpacked, target.join("ubol")).map_err(|e| e.to_string())
}

fn unzip(bytes: &[u8], dest: &Path) -> Result<(), String> {
    use std::io::Read;
    let mut archive = zip::ZipArchive::new(std::io::Cursor::new(bytes)).map_err(|e| e.to_string())?;
    if archive.len() > UBOL_MAX_ENTRIES {
        return Err("too many files in the download".into());
    }
    let mut left = UBOL_MAX_UNPACKED;
    for i in 0..archive.len() {
        let file = archive.by_index(i).map_err(|e| e.to_string())?;
        let Some(rel) = file.enclosed_name() else {
            return Err("unsafe path in the download".into());
        };
        let out = dest.join(rel);
        if file.is_dir() {
            std::fs::create_dir_all(&out).map_err(|e| e.to_string())?;
            continue;
        }
        if let Some(parent) = out.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let mut writer = std::fs::File::create(&out).map_err(|e| e.to_string())?;
        // Counts real inflated bytes, not the sizes the archive claims.
        let written = std::io::copy(&mut file.take(left + 1), &mut writer).map_err(|e| e.to_string())?;
        if written > left {
            return Err("the download unpacks too large".into());
        }
        left -= written;
    }
    Ok(())
}

/// The extension root: the archive itself, or its single top-level folder.
fn manifest_dir(dir: &Path) -> Option<PathBuf> {
    if dir.join("manifest.json").is_file() {
        return Some(dir.to_path_buf());
    }
    std::fs::read_dir(dir)
        .ok()?
        .flatten()
        .map(|e| e.path())
        .find(|p| p.is_dir() && p.join("manifest.json").is_file())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn list_matches_hosts_and_their_subdomains() {
        set_blocked(parse_list("doubleclick.net\n# comment\n\nads.example.com\nbad host\n"));
        assert!(is_blocked("doubleclick.net"));
        assert!(is_blocked("stats.g.doubleclick.net"));
        assert!(is_blocked("ADS.example.com."));
        assert!(!is_blocked("example.com"));
        assert!(!is_blocked("notdoubleclick.net"));
    }

    #[test]
    fn versions_are_plain_dotted_numbers() {
        assert!(valid_version("2026.1006.1931"));
        assert!(valid_version("1"));
        for v in ["../evil", "", ".", "..", "...", "1..2", ".1", "1.", "1.2.3.4.5", "1.2a"] {
            assert!(!valid_version(v), "{v}");
        }
    }

    #[test]
    fn asset_urls_stay_in_the_release_folder() {
        let base = "https://github.com/uBlockOrigin/uBOL-home/releases/download";
        assert!(valid_asset_url(&format!("{base}/2026.1006.1931/uBOLite_2026.1006.1931.chromium.zip")).is_some());
        for raw in [
            format!("{base}/../../../../attacker/repo/releases/download/v1/x.chromium.zip"),
            format!("{base}/v1/x/y.chromium.zip"),
            format!("{base}/x.chromium.zip"),
            "http://github.com/uBlockOrigin/uBOL-home/releases/download/v1/x.chromium.zip".into(),
            "https://github.com.evil.io/uBlockOrigin/uBOL-home/releases/download/v1/x.chromium.zip".into(),
            "https://user@github.com/uBlockOrigin/uBOL-home/releases/download/v1/x.chromium.zip".into(),
        ] {
            assert!(valid_asset_url(&raw).is_none(), "{raw}");
        }
    }

    #[test]
    fn digest_must_match() {
        let sum = "sha256:2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824";
        assert!(digest_matches(sum, b"hello"));
        assert!(!digest_matches(sum, b"hellO"));
        assert!(!digest_matches("md5:abc", b"hello"));
        assert!(!digest_matches("sha256:", b"hello"));
    }

    #[test]
    fn unzip_caps_entries_and_size_and_refuses_escapes() {
        use std::io::Write;
        let dir = std::env::temp_dir().join(format!("rf-ubol-test-{}", std::process::id()));
        let build = |names: &[(&str, usize)]| {
            let mut buf = std::io::Cursor::new(Vec::new());
            let mut w = zip::ZipWriter::new(&mut buf);
            let o = zip::write::SimpleFileOptions::default();
            for (name, len) in names {
                w.start_file(*name, o).unwrap();
                w.write_all(&vec![b'a'; *len]).unwrap();
            }
            w.finish().unwrap();
            buf.into_inner()
        };
        assert!(unzip(&build(&[("ubol/manifest.json", 10)]), &dir).is_ok());
        assert!(unzip(&build(&[("../evil.txt", 1)]), &dir).is_err());
        let many: Vec<(String, usize)> = (0..=UBOL_MAX_ENTRIES).map(|i| (format!("f{i}"), 0)).collect();
        let many: Vec<(&str, usize)> = many.iter().map(|(n, l)| (n.as_str(), *l)).collect();
        assert!(unzip(&build(&many), &dir).is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
