use std::sync::OnceLock;

use tauri::AppHandle;

use media_engine::{
    url::{validate_http_url, validate_ytdlp_search},
    ytdlp_args::{insert_options_before_urls, push_url_positionals, IGNORE_CONFIG},
};
use crate::ytdlp_binary::{ytdlp_push_js_runtime_args, ytdlp_shell_command};
use crate::ytdlp_rate_limit::{
    ytdlp_push_politeness_args, ytdlp_register_rate_limit_from_stderr,
    ytdlp_subprocess_rate_gate_wait,
};

use super::music_entries::{
    best_thumbnail_url, collect_album_track_entries, collect_music_browse_playlists,
    entry_url_looks_like_channel_tab, humanize_music_ytdlp_error, is_channel_tab_title,
    is_music_album_browse_url, is_youtube_channel_id, is_youtube_music_browse_id,
    resolve_music_entry_url, stable_music_entry_id, MusicBrowseResult, MusicPlaylistPage,
    MusicTrackInfo,
};
use super::{
    cookie_browser_label, format_music_ytdlp_cookie_fallback_failure,
    ytdlp_has_configured_cookie_source, ytdlp_music_cookie_retry_args,
    ytdlp_push_cookie_cli_args, ytdlp_stderr_is_missing_js_runtime, JS_RUNTIME_MISSING_PREFIX,
};

/// Serialize concurrent music browse / playlist yt-dlp calls (panel + bottom bar).
fn music_ytdlp_mutex() -> &'static tokio::sync::Mutex<()> {
    static MUTEX: OnceLock<tokio::sync::Mutex<()>> = OnceLock::new();
    MUTEX.get_or_init(|| tokio::sync::Mutex::new(()))
}

/// Fetch artist/channel page and return child playlists/albums.
/// Uses `--flat-playlist -J` for speed; parent thumbnail fills missing shelf art.
#[tauri::command]
pub async fn get_music_browse_info(
    app: AppHandle,
    url: String,
    browser_cookies: Option<String>,
    cookie_file: Option<String>,
) -> Result<MusicBrowseResult, String> {
    let _guard = music_ytdlp_mutex()
        .lock()
        .await;

    let mut args: Vec<String> = vec![
        "--flat-playlist".into(),
        "-J".into(),
        "--no-warnings".into(),
    ];
    ytdlp_push_politeness_args(&mut args);
    run_ytdlp_json_with_cookie_fallback(
        &app,
        args,
        url,
        browser_cookies.as_deref(),
        cookie_file.as_deref(),
        "browse",
    )
    .await
    .and_then(|root| {
        let title = root["title"].as_str().unwrap_or("").to_string();
        let thumbnail = best_thumbnail_url(&root);
        let playlists = collect_music_browse_playlists(&root, &thumbnail);

        let browse_kind = if playlists.is_empty() {
            let had_channel_tabs = root["entries"].as_array().is_some_and(|entries| {
                entries.iter().any(|entry| {
                    let raw_id = entry["id"].as_str().unwrap_or("");
                    let entry_title = entry["title"].as_str().unwrap_or("");
                    let entry_url = resolve_music_entry_url(entry, raw_id);
                    is_channel_tab_title(entry_title)
                        || raw_id.starts_with("UU")
                        || entry_url_looks_like_channel_tab(&entry_url)
                        || (entry["_type"].as_str() == Some("channel")
                            && is_youtube_channel_id(raw_id))
                })
            });
            if had_channel_tabs {
                Some("channel_tabs_only".to_string())
            } else {
                None
            }
        } else {
            None
        };

        Ok(MusicBrowseResult {
            title,
            thumbnail,
            playlists,
            browse_kind,
        })
    })
}

pub(crate) async fn run_ytdlp_json(
    app: &AppHandle,
    mut args: Vec<String>,
    timeout_label: &str,
) -> Result<serde_json::Value, String> {
    let mut extra = vec![IGNORE_CONFIG.to_string()];
    ytdlp_push_politeness_args(&mut extra);
    ytdlp_push_js_runtime_args(app, &mut extra);
    insert_options_before_urls(&mut args, extra);
    ytdlp_subprocess_rate_gate_wait().await?;

    let output = tokio::time::timeout(
        std::time::Duration::from_secs(90),
        crate::child_job::output(ytdlp_shell_command(app)?.args(&args)),
    )
    .await
    .map_err(|_| format!("yt-dlp {} timed out after 90s", timeout_label))?
    .map_err(|e| format!("Failed to run yt-dlp: {}", e))?;

    if !output.status.success() {
        let err = String::from_utf8_lossy(&output.stderr).to_string();
        ytdlp_register_rate_limit_from_stderr(&err).await;
        if ytdlp_stderr_is_missing_js_runtime(&err) {
            return Err(format!("{}{}", JS_RUNTIME_MISSING_PREFIX, err));
        }
        return Err(humanize_music_ytdlp_error(&err));
    }

    serde_json::from_slice(&output.stdout)
        .map_err(|e| format!("Failed to parse yt-dlp JSON: {}", e))
}

pub(crate) async fn run_ytdlp_json_with_cookie_fallback(
    app: &AppHandle,
    prefix_args: Vec<String>,
    url: String,
    browser_cookies: Option<&str>,
    cookie_file: Option<&str>,
    timeout_label: &str,
) -> Result<serde_json::Value, String> {
    let url = validate_http_url(&url).map_err(|e| e.message)?;
    run_ytdlp_json_validated_with_cookie_fallback(app, prefix_args, url, browser_cookies, cookie_file, timeout_label)
        .await
}

/// `url` must already have passed `validate_http_url` or `validate_ytdlp_search`.
pub(crate) async fn run_ytdlp_json_validated_with_cookie_fallback(
    app: &AppHandle,
    prefix_args: Vec<String>,
    url: String,
    browser_cookies: Option<&str>,
    cookie_file: Option<&str>,
    timeout_label: &str,
) -> Result<serde_json::Value, String> {
    let mut args = prefix_args.clone();
    push_url_positionals(&mut args, [url.clone()]);
    match run_ytdlp_json(app, args, timeout_label).await {
        Ok(root) => Ok(root),
        Err(without_err) if ytdlp_has_configured_cookie_source(browser_cookies, cookie_file) => {
            let label = browser_cookies
                .map(cookie_browser_label)
                .unwrap_or("cookie file");
            crate::rf_log!(
                "download.ytdlp",
                log::Level::Warn,
                "yt-dlp {} failed without cookies; retrying with {}: {}",
                timeout_label,
                label,
                without_err.lines().next().unwrap_or(&without_err)
            );
            let (browser, file, cookie_guard) =
                match ytdlp_music_cookie_retry_args(app, browser_cookies, cookie_file).await {
                    Ok(args) => args,
                    Err(export_err) => {
                        return Err(format!(
                            "{export_err}\n\nWithout cookies: {}",
                            humanize_music_ytdlp_error(&without_err)
                        ));
                    }
                };
            let export_summary = cookie_guard.as_ref().map(|g| g.report.summary_line());
            let mut retry_args = prefix_args;
            ytdlp_push_cookie_cli_args(
                app,
                &mut retry_args,
                file.as_deref(),
                browser.as_deref(),
            )?;
            push_url_positionals(&mut retry_args, [url]);
            match run_ytdlp_json(app, retry_args, timeout_label).await {
                Ok(root) => Ok(root),
                Err(with_err) => {
                    let mut msg = format_music_ytdlp_cookie_fallback_failure(
                        &without_err,
                        &with_err,
                        browser_cookies,
                    );
                    if let Some(summary) = export_summary {
                        msg = format!("{msg}\n{summary}");
                    }
                    Err(msg)
                }
            }
        }
        Err(err) => Err(err),
    }
}

async fn fetch_album_tracks_page(
    app: &AppHandle,
    url: &str,
    offset: u32,
    limit: u32,
    browser_cookies: Option<&str>,
    cookie_file: Option<&str>,
) -> Result<MusicPlaylistPage, String> {
    let limit = limit.max(1).min(100);
    let start = offset + 1;
    let end = offset + limit;

    let flat_prefix: Vec<String> = vec![
        "--flat-playlist".into(),
        "-J".into(),
        "--no-warnings".into(),
        "--playlist-start".into(),
        start.to_string(),
        "--playlist-end".into(),
        end.to_string(),
    ];

    match run_ytdlp_json_with_cookie_fallback(
        app,
        flat_prefix,
        url.to_string(),
        browser_cookies,
        cookie_file,
        "playlist page",
    )
    .await
    {
        Ok(root) => Ok(playlist_page_from_root(&root, offset, limit, url)),
        Err(flat_err)
            if flat_err.contains("Failed to resolve album to playlist")
                || flat_err.contains("resolve album") =>
        {
            let browse_prefix: Vec<String> = vec!["-J".into(), "--no-warnings".into()];
            let root = run_ytdlp_json_with_cookie_fallback(
                app,
                browse_prefix,
                url.to_string(),
                browser_cookies,
                cookie_file,
                "album browse",
            )
            .await?;
            let track_entries = collect_album_track_entries(&root);
            let total = track_entries.len() as u32;
            let slice: Vec<_> = track_entries
                .into_iter()
                .skip(offset as usize)
                .take(limit as usize)
                .collect();
            let playlist_thumb = best_thumbnail_url(&root);
            let mut items = Vec::new();
            for entry in slice {
                let raw_id = entry["id"].as_str().unwrap_or("").to_string();
                let item_title = entry["title"].as_str().unwrap_or("").to_string();
                let entry_url = resolve_music_entry_url(&entry, &raw_id);
                if entry_url.is_empty() {
                    continue;
                }
                let stable_id = stable_music_entry_id(&entry, &raw_id, &entry_url);
                items.push(MusicTrackInfo {
                    id: stable_id,
                    title: item_title,
                    url: entry_url,
                    duration: entry["duration"].as_f64(),
                    thumbnail: best_thumbnail_url(&entry).or_else(|| playlist_thumb.clone()),
                    artist: entry["artist"]
                        .as_str()
                        .or_else(|| entry["uploader"].as_str())
                        .map(String::from),
                    album: entry["album"].as_str().map(String::from),
                });
            }
            let fetched = offset + items.len() as u32;
            let mut page = playlist_root_meta_from_ytdlp(&root, url);
            page.items = items;
            page.has_more = fetched < total;
            page.total = Some(total);
            Ok(page)
        }
        Err(other) => Err(other),
    }
}

fn extract_playlist_list_id(url: &str) -> Option<String> {
    let lower = url.to_ascii_lowercase();
    let marker = "list=";
    let idx = lower.find(marker)?;
    let tail = &url[idx + marker.len()..];
    let end = tail
        .find(['&', '#', '?'])
        .map(|i| &tail[..i])
        .unwrap_or(tail)
        .trim();
    if end.is_empty() {
        None
    } else {
        Some(end.to_string())
    }
}

fn infer_playlist_kind_ytdlp(root: &serde_json::Value, list_url: &str) -> String {
    if is_music_album_browse_url(list_url) {
        return "album".to_string();
    }
    if let Some(id) = extract_playlist_list_id(list_url) {
        if id.starts_with("OLAK") || id.starts_with("OL") {
            return "album".to_string();
        }
        if id.starts_with("RD") {
            return "mix".to_string();
        }
        if id.starts_with("PL") {
            return "userPlaylist".to_string();
        }
    }
    if root["id"]
        .as_str()
        .map(|id| id.starts_with("MPAD"))
        .unwrap_or(false)
    {
        return "album".to_string();
    }
    "unknown".to_string()
}

fn browse_entity_url_from_ytdlp(root: &serde_json::Value, list_url: &str) -> Option<String> {
    if is_music_album_browse_url(list_url) {
        return Some(list_url.trim().to_string());
    }
    if let Some(id) = root["id"].as_str() {
        if is_youtube_music_browse_id(id) {
            return Some(format!("https://music.youtube.com/browse/{}", id));
        }
    }
    None
}

fn curator_fields_from_ytdlp_root(
    root: &serde_json::Value,
) -> (Option<String>, Option<String>, Option<String>) {
    let name = root["uploader"]
        .as_str()
        .or_else(|| root["channel"].as_str())
        .or_else(|| root["artist"].as_str())
        .map(String::from);
    let id = root["channel_id"]
        .as_str()
        .or_else(|| root["uploader_id"].as_str())
        .map(String::from);
    let url = root["channel_url"]
        .as_str()
        .or_else(|| root["uploader_url"].as_str())
        .map(String::from);
    (name, id, url)
}

fn playlist_root_meta_from_ytdlp(root: &serde_json::Value, list_url: &str) -> MusicPlaylistPage {
    let declared_track_count = root["playlist_count"].as_u64().map(|n| n as u32);
    let (curator_name, curator_id, curator_url) = curator_fields_from_ytdlp_root(root);
    MusicPlaylistPage {
        items: Vec::new(),
        has_more: false,
        total: declared_track_count,
        title: root["title"].as_str().map(String::from),
        cover_url: best_thumbnail_url(root),
        playlist_kind: Some(infer_playlist_kind_ytdlp(root, list_url)),
        declared_track_count,
        curator_name,
        curator_id,
        curator_url,
        browse_entity_url: browse_entity_url_from_ytdlp(root, list_url),
        release_year: root["release_year"].as_u64().map(|n| n as u32),
    }
}

fn playlist_page_from_root(
    root: &serde_json::Value,
    offset: u32,
    limit: u32,
    list_url: &str,
) -> MusicPlaylistPage {
    let total = root["playlist_count"].as_u64().map(|n| n as u32);
    let mut items = Vec::new();
    let entries = root["entries"].as_array().map(|v| v.as_slice()).unwrap_or_default();
    let playlist_thumb = best_thumbnail_url(root);
    for entry in entries {
        let raw_id = entry["id"].as_str().unwrap_or("").to_string();
        let item_title = entry["title"].as_str().unwrap_or("").to_string();
        let entry_url = resolve_music_entry_url(entry, &raw_id);
        if entry_url.is_empty() {
            continue;
        }
        let stable_id = stable_music_entry_id(entry, &raw_id, &entry_url);
        let duration = entry["duration"].as_f64();
        let thumb = best_thumbnail_url(entry).or_else(|| playlist_thumb.clone());
        let artist = entry["artist"]
            .as_str()
            .or_else(|| entry["uploader"].as_str())
            .map(String::from);
        let album = entry["album"].as_str().map(String::from);
        items.push(MusicTrackInfo {
            id: stable_id,
            title: item_title,
            url: entry_url,
            duration,
            thumbnail: thumb,
            artist,
            album,
        });
    }
    let has_more = match total {
        Some(t) => (offset + items.len() as u32) < t,
        None => items.len() as u32 == limit,
    };
    let mut page = playlist_root_meta_from_ytdlp(root, list_url);
    page.items = items;
    page.has_more = has_more;
    page
}

/// Fetch a page of tracks from a playlist URL.
/// `offset` is 0-based; `limit` is the page size (default 10).
#[tauri::command]
pub async fn get_playlist_items_page(
    app: AppHandle,
    url: String,
    offset: u32,
    limit: u32,
    browser_cookies: Option<String>,
    cookie_file: Option<String>,
) -> Result<MusicPlaylistPage, String> {
    let _guard = music_ytdlp_mutex()
        .lock()
        .await;

    let cookie_file_ref = cookie_file.as_deref();
    let browser_ref = browser_cookies.as_deref();

    if is_music_album_browse_url(&url) {
        return fetch_album_tracks_page(
            &app,
            &url,
            offset,
            limit,
            browser_ref,
            cookie_file_ref,
        )
        .await;
    }

    let limit = limit.max(1).min(100);
    let start = offset + 1;
    let end = offset + limit;

    let prefix_args: Vec<String> = vec![
        "--flat-playlist".into(),
        "-J".into(),
        "--no-warnings".into(),
        "--playlist-start".into(),
        start.to_string(),
        "--playlist-end".into(),
        end.to_string(),
    ];
    let list_url = url.clone();
    // Playlist import searches each song with `ytsearchN:`; everything else here is a link.
    let root = if url.trim_start().starts_with("ytsearch") {
        let search = validate_ytdlp_search(&url).map_err(|e| e.message)?;
        run_ytdlp_json_validated_with_cookie_fallback(
            &app,
            prefix_args,
            search,
            browser_ref,
            cookie_file_ref,
            "song search",
        )
        .await?
    } else {
        run_ytdlp_json_with_cookie_fallback(
            &app,
            prefix_args,
            url,
            browser_ref,
            cookie_file_ref,
            "playlist page",
        )
        .await?
    };
    Ok(playlist_page_from_root(&root, offset, limit, &list_url))
}
