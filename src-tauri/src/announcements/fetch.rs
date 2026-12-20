use super::apply;
use std::time::Duration;
use tauri::{AppHandle, Manager};

const URL: &str = "https://ruforge.app/announcements.json";
const CACHE_FILE: &str = "announcements.json";
// Polls go stale fast; If-None-Match keeps a 15 min cadence to an empty 304 most of the time.
const REFRESH_EVERY: Duration = Duration::from_secs(15 * 60);
// Autostart fetches at login, often before the network is up; back off from here to REFRESH_EVERY.
const FIRST_RETRY: Duration = Duration::from_secs(30);
const MAX_BYTES: usize = 256 * 1024;

fn cache_path(app: &AppHandle) -> Option<std::path::PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join(CACHE_FILE))
}

/// Loads the verified cache, then fetches on launch and every 15 min. Debug builds fetch once, so a
/// body fed through `announcements_ingest_debug` is not replaced mid-session.
pub fn spawn_refresh(app: &AppHandle) {
    if let Some(text) = cache_path(app).and_then(|p| std::fs::read_to_string(p).ok()) {
        // The cache is re-verified: a file edited on disk gets no more trust than one off the wire.
        if let Err(e) = apply(app, &text) {
            log::warn!("announcements cache rejected: {e}");
        }
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let client = match reqwest::Client::builder().timeout(Duration::from_secs(10)).build() {
            Ok(c) => c,
            Err(e) => {
                log::warn!("announcements client failed: {e}");
                return;
            }
        };
        let mut etag: Option<String> = None;
        let mut retry = FIRST_RETRY;
        loop {
            let result = refresh(&app, &client, &mut etag).await;
            if cfg!(debug_assertions) {
                if let Err(e) = result {
                    log::warn!("announcements fetch failed: {e}");
                }
                return;
            }
            let wait = match result {
                Ok(()) => {
                    retry = FIRST_RETRY;
                    REFRESH_EVERY
                }
                Err(e) => {
                    log::warn!("announcements fetch failed: {e}");
                    let wait = retry;
                    retry = (retry * 2).min(REFRESH_EVERY);
                    wait
                }
            };
            tokio::time::sleep(wait).await;
        }
    });
}

async fn refresh(
    app: &AppHandle,
    client: &reqwest::Client,
    etag: &mut Option<String>,
) -> Result<(), String> {
    let mut req = client.get(URL);
    if let Some(tag) = etag.as_deref() {
        req = req.header(reqwest::header::IF_NONE_MATCH, tag);
    }
    let resp = req.send().await.map_err(|e| e.to_string())?;
    if resp.status() == reqwest::StatusCode::NOT_MODIFIED {
        return Ok(());
    }
    if !resp.status().is_success() {
        return Err(format!("HTTP {}", resp.status()));
    }
    let new_tag = resp
        .headers()
        .get(reqwest::header::ETAG)
        .and_then(|v| v.to_str().ok())
        .map(str::to_owned);
    let text = resp.text().await.map_err(|e| e.to_string())?;
    if text.len() > MAX_BYTES {
        return Err("announcements file too large".into());
    }
    apply(app, &text)?;
    *etag = new_tag;
    if let Some(path) = cache_path(app) {
        if let Some(dir) = path.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let _ = std::fs::write(path, text);
    }
    Ok(())
}
