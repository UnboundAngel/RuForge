use std::sync::OnceLock;
use std::time::{Duration, Instant};

use reqwest::StatusCode;

use super::activity::{is_archive_host, is_mbid};
use crate::commands::musicmeta::build_http_client;

/// A skip through a playlist would otherwise fire one HEAD per track at once.
const MIN_GAP: Duration = Duration::from_millis(300);

fn client() -> Option<&'static reqwest::Client> {
    static CLIENT: OnceLock<Option<reqwest::Client>> = OnceLock::new();
    CLIENT.get_or_init(build_http_client).as_ref()
}

/// Cover Art Archive has its own host, so it does not share the MusicBrainz gate.
async fn gap_wait() {
    static LAST: OnceLock<tokio::sync::Mutex<Option<Instant>>> = OnceLock::new();
    let mut last = LAST.get_or_init(|| tokio::sync::Mutex::new(None)).lock().await;
    if let Some(wait) = last.and_then(|t| MIN_GAP.checked_sub(t.elapsed())) {
        tokio::time::sleep(wait).await;
    }
    *last = Some(Instant::now());
}

/// Discord renders only what it can fetch, and Cover Art Archive answers with a
/// redirect chain (or a 404 when a release has no front cover). Resolve it here so
/// Discord gets a direct image or nothing. `Ok(None)` means the release has no cover;
/// `Err` means the lookup failed (throttled, blocked, down) and is worth retrying later.
pub(super) async fn resolve(release_id: &str) -> Result<Option<String>, String> {
    if !is_mbid(release_id) {
        return Ok(None);
    }
    let client = client().ok_or("http client")?;
    gap_wait().await;
    let res = client
        .head(format!("https://coverartarchive.org/release/{release_id}/front-500"))
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if res.status() == StatusCode::NOT_FOUND {
        return Ok(None);
    }
    if !res.status().is_success() {
        return Err(res.status().to_string());
    }
    let is_image = res
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .is_some_and(|ct| ct.starts_with("image/"));
    Ok((is_archive_host(res.url()) && is_image).then(|| res.url().to_string()))
}
