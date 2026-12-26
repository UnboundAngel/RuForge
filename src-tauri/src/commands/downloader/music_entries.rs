use std::collections::HashSet;

use serde::{Deserialize, Serialize};

use crate::cover_bars::unbarred_thumbnail_url;
use crate::ytdlp_rate_limit::ytdlp_stderr_is_rate_limited;

use super::{
    humanize_outdated_ytdlp_error, ytdlp_stderr_is_missing_js_runtime,
    ytdlp_stderr_is_outdated_solver,
};

/// Reject page URLs yt-dlp sometimes puts in thumbnail fields (causes broken img tags in the UI).
fn is_probable_image_url(url: &str) -> bool {
    let u = url.trim().to_lowercase();
    if u.is_empty() {
        return false;
    }
    if u.contains("youtube.com/playlist")
        || u.contains("music.youtube.com/playlist")
        || u.contains("youtube.com/watch")
        || u.contains("music.youtube.com/watch")
        || u.contains("youtube.com/channel")
        || u.contains("music.youtube.com/channel")
        || u.contains("music.youtube.com/browse")
        || u.contains("youtu.be/")
    {
        return false;
    }
    if u.contains("ytimg.com")
        || u.contains("ggpht.com")
        || u.contains("googleusercontent.com")
        || u.contains("gstatic.com")
    {
        return true;
    }
    u.ends_with(".jpg")
        || u.ends_with(".jpeg")
        || u.ends_with(".png")
        || u.ends_with(".webp")
        || u.ends_with(".gif")
}

fn normalize_thumbnail_url(raw: &str) -> Option<String> {
    let s = raw.trim();
    if s.is_empty() {
        return None;
    }
    let normalized = if s.starts_with("//") {
        format!("https:{s}")
    } else {
        s.to_string()
    };
    if is_probable_image_url(&normalized) {
        Some(unbarred_thumbnail_url(normalized))
    } else {
        None
    }
}

fn thumbnail_area(t: &serde_json::Value) -> u64 {
    let w = t.get("width").and_then(|v| v.as_u64()).unwrap_or(0);
    let h = t.get("height").and_then(|v| v.as_u64()).unwrap_or(0);
    w.saturating_mul(h)
}

fn thumbnail_from_thumbnails_array(arr: &[serde_json::Value]) -> Option<String> {
    // OLAK/s_p root art may list maxresdefault without CDN query params; that URL 200s with a
    // gray placeholder. Prefer signed (?...) entries by declared width*height.
    let mut best_signed: Option<(u64, String)> = None;
    let mut best_any: Option<(u64, String)> = None;
    for t in arr {
        let Some(raw) = t.get("url").and_then(|u| u.as_str()) else {
            continue;
        };
        let Some(norm) = normalize_thumbnail_url(raw) else {
            continue;
        };
        let area = thumbnail_area(t);
        if raw.contains('?') {
            if best_signed.as_ref().is_none_or(|(best, _)| area >= *best) {
                best_signed = Some((area, norm.clone()));
            }
        }
        if best_any.as_ref().is_none_or(|(best, _)| area >= *best) {
            best_any = Some((area, norm));
        }
    }
    best_signed.or(best_any).map(|(_, u)| u)
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MusicPlaylistInfo {
    pub id: String,
    pub title: String,
    pub url: String,
    pub thumbnail: Option<String>,
    pub track_count: Option<u32>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MusicBrowseResult {
    pub title: String,
    pub thumbnail: Option<String>,
    pub playlists: Vec<MusicPlaylistInfo>,
    /// When set to `channel_tabs_only`, yt-dlp only returned Videos/Shorts/Live-style tabs.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub browse_kind: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MusicTrackInfo {
    pub id: String,
    pub title: String,
    pub url: String,
    pub duration: Option<f64>,
    pub thumbnail: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MusicPlaylistPage {
    pub items: Vec<MusicTrackInfo>,
    pub has_more: bool,
    pub total: Option<u32>,
    pub title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cover_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub playlist_kind: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub declared_track_count: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub curator_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub curator_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub curator_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub browse_entity_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub release_year: Option<u32>,
}

pub(crate) fn best_thumbnail_url(entry: &serde_json::Value) -> Option<String> {
    if let Some(s) = entry.get("thumbnail").and_then(|v| v.as_str()) {
        if let Some(u) = normalize_thumbnail_url(s) {
            return Some(u);
        }
    }
    if let Some(arr) = entry.get("thumbnails").and_then(|v| v.as_array()) {
        if let Some(u) = thumbnail_from_thumbnails_array(arr) {
            return Some(u);
        }
    }
    if let Some(s) = entry.get("playlist_thumbnail").and_then(|v| v.as_str()) {
        if let Some(u) = normalize_thumbnail_url(s) {
            return Some(u);
        }
    }
    for key in ["channel_thumbnail", "uploader_thumbnail", "avatar"] {
        if let Some(s) = entry.get(key).and_then(|v| v.as_str()) {
            if let Some(u) = normalize_thumbnail_url(s) {
                return Some(u);
            }
        }
    }
    for key in ["channel_thumbnails", "avatar_thumbnails"] {
        if let Some(arr) = entry.get(key).and_then(|v| v.as_array()) {
            if let Some(u) = thumbnail_from_thumbnails_array(arr) {
                return Some(u);
            }
        }
    }
    None
}

pub(super) fn is_youtube_channel_id(id: &str) -> bool {
    let id = id.trim();
    id.len() == 24 && id.starts_with("UC")
}

fn is_youtube_playlist_list_id(id: &str) -> bool {
    let id = id.trim();
    id.starts_with("PL")
        || id.starts_with("OL")
        || id.starts_with("VL")
        || id.starts_with("RD")
        || id.starts_with("UU")
        || id.starts_with("LL")
        || id.starts_with("FL")
        || id.starts_with("LP")
}

/// YouTube Music browse entity ids (albums, artists, shelves) — not valid as `watch?v=` ids.
pub(super) fn is_youtube_music_browse_id(id: &str) -> bool {
    let id = id.trim();
    if id.len() < 8 {
        return false;
    }
    id.starts_with("MPAD")
        || id.starts_with("MPRE")
        || id.starts_with("MPLY")
        || id.starts_with("MPLA")
        || id.starts_with("MPED")
        || (id.starts_with("MP")
            && id.len() >= 10
            && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-'))
}

pub(super) fn is_music_album_browse_url(url: &str) -> bool {
    let lower = url.to_ascii_lowercase();
    let Some(at) = lower.find("music.youtube.com/browse/") else {
        return false;
    };
    // Browse ids are case-sensitive (MPAD...), so only the host is matched lowercased.
    // ASCII lowercasing keeps byte offsets, so `at` indexes the original url too.
    url[at + "music.youtube.com/browse/".len()..]
        .split(&['?', '#'][..])
        .next()
        .map(is_youtube_music_browse_id)
        .unwrap_or(false)
}

pub(super) fn is_channel_tab_title(title: &str) -> bool {
    let t = title.trim().to_ascii_lowercase();
    t == "videos"
        || t == "uploads"
        || t == "shorts"
        || t == "live"
        || t == "streams"
        || t == "popular videos"
        || t.ends_with(" - videos")
}

pub(super) fn entry_url_looks_like_channel_tab(url: &str) -> bool {
    let u = url.to_ascii_lowercase();
    u.contains("/shorts")
        || u.contains("/streams")
        || (u.contains("/live") && !u.contains("music.youtube.com/browse/"))
}

pub(super) fn humanize_music_ytdlp_error(stderr: &str) -> String {
    if !ytdlp_stderr_is_missing_js_runtime(stderr) && ytdlp_stderr_is_outdated_solver(stderr) {
        return humanize_outdated_ytdlp_error(stderr);
    }
    if ytdlp_stderr_is_rate_limited(stderr) {
        return "YouTube rate-limited this session. Wait a few minutes, turn off Auto-save in Explore, \
                lower concurrent downloads, and add a batch start delay in Settings."
            .to_string();
    }
    if stderr.contains("Failed to resolve album to playlist") {
        return "This album page could not be resolved to a track list. Open the album in Explore, \
                wait for it to finish loading, then try Pick tracks again — or update yt-dlp in Settings."
            .to_string();
    }
    if stderr.contains("timed out") || stderr.contains("Timeout") {
        return "yt-dlp timed out. Try again, or open the Albums/Browse tab before Pick tracks."
            .to_string();
    }
    format!("yt-dlp error: {}", stderr.trim())
}

/// Channel tab suffix when yt-dlp only provides a UC id (Videos / Shorts / Live / Streams).
fn channel_tab_path_from_title(title: &str) -> &'static str {
    let t = title.to_ascii_lowercase();
    if t.contains("short") {
        "shorts"
    } else if t.contains("live") {
        "live"
    } else if t.contains("stream") {
        "streams"
    } else {
        "videos"
    }
}

/// Never synthesize `playlist?list=UC…` — channel ids are not playlist list ids.
pub(super) fn resolve_music_entry_url(entry: &serde_json::Value, id: &str) -> String {
    if let Some(u) = entry["url"]
        .as_str()
        .or_else(|| entry["webpage_url"].as_str())
    {
        let trimmed = u.trim();
        if !trimmed.is_empty() {
            return trimmed.to_string();
        }
    }
    let id = id.trim();
    if is_youtube_playlist_list_id(id) {
        return format!("https://music.youtube.com/playlist?list={}", id);
    }
    if is_youtube_channel_id(id) {
        let title = entry["title"].as_str().unwrap_or("");
        let tab = channel_tab_path_from_title(title);
        return format!("https://www.youtube.com/channel/{}/{}", id, tab);
    }
    if is_youtube_music_browse_id(id) {
        return format!("https://music.youtube.com/browse/{}", id);
    }
    if !id.is_empty() && entry["duration"].is_number() {
        return format!("https://www.youtube.com/watch?v={}", id);
    }
    if !id.is_empty() && id.len() == 11 {
        return format!("https://www.youtube.com/watch?v={}", id);
    }
    if !id.is_empty() {
        return format!("https://music.youtube.com/browse/{}", id);
    }
    String::new()
}

fn should_include_music_browse_entry(entry: &serde_json::Value, entry_url: &str) -> bool {
    let raw_id = entry["id"].as_str().unwrap_or("").trim();
    let title = entry["title"].as_str().unwrap_or("").trim();

    if title.is_empty() && raw_id.is_empty() && entry_url.is_empty() {
        return false;
    }

    if is_channel_tab_title(title) {
        return false;
    }
    if raw_id.starts_with("UU") {
        return false;
    }
    if entry_url_looks_like_channel_tab(entry_url) {
        return false;
    }

    if let Some(count) = entry["playlist_count"].as_u64() {
        if count > 80
            && !is_youtube_music_browse_id(raw_id)
            && !(is_youtube_playlist_list_id(raw_id) && raw_id.starts_with("OLAK"))
        {
            return false;
        }
    }

    if is_youtube_music_browse_id(raw_id) {
        return true;
    }
    if is_youtube_playlist_list_id(raw_id) && !raw_id.starts_with("UU") {
        return true;
    }

    let entry_type = entry["_type"].as_str().unwrap_or("");
    if entry_type == "video" || entry_type == "url" {
        return false;
    }
    if entry_type == "channel" && is_youtube_channel_id(raw_id) {
        return false;
    }
    entry_type == "playlist" || entry_type == "url_transparent"
}

fn music_browse_entry_to_playlist(
    entry: &serde_json::Value,
    parent_thumb: &Option<String>,
) -> Option<MusicPlaylistInfo> {
    let raw_id = entry["id"].as_str().unwrap_or("").to_string();
    let playlist_title = entry["title"].as_str().unwrap_or("").to_string();
    let entry_url = resolve_music_entry_url(entry, &raw_id);
    if entry_url.is_empty() && playlist_title.is_empty() {
        return None;
    }
    if !should_include_music_browse_entry(entry, &entry_url) {
        return None;
    }
    let stable_id = stable_music_entry_id(entry, &raw_id, &entry_url);
    let track_count = entry["playlist_count"].as_u64().map(|n| n as u32);
    let thumb = best_thumbnail_url(entry).or_else(|| parent_thumb.clone());
    Some(MusicPlaylistInfo {
        id: stable_id,
        title: playlist_title,
        url: entry_url,
        thumbnail: thumb,
        track_count,
    })
}

fn push_music_browse_entry(
    entry: &serde_json::Value,
    parent_thumb: &Option<String>,
    seen: &mut HashSet<String>,
    playlists: &mut Vec<MusicPlaylistInfo>,
) {
    if let Some(pl) = music_browse_entry_to_playlist(entry, parent_thumb) {
        if seen.insert(pl.id.clone()) {
            playlists.push(pl);
        }
    }
}

fn walk_music_browse_entries(
    value: &serde_json::Value,
    depth: u32,
    parent_thumb: &Option<String>,
    seen: &mut HashSet<String>,
    playlists: &mut Vec<MusicPlaylistInfo>,
) {
    if depth > 6 {
        return;
    }
    if let Some(arr) = value.get("entries").and_then(|v| v.as_array()) {
        for entry in arr {
            push_music_browse_entry(entry, parent_thumb, seen, playlists);
            walk_music_browse_entries(entry, depth + 1, parent_thumb, seen, playlists);
        }
    }
}

pub(super) fn collect_music_browse_playlists(
    root: &serde_json::Value,
    parent_thumb: &Option<String>,
) -> Vec<MusicPlaylistInfo> {
    let mut seen = HashSet::new();
    let mut playlists = Vec::new();

    if let Some(entries) = root["entries"].as_array() {
        for entry in entries {
            push_music_browse_entry(entry, parent_thumb, &mut seen, &mut playlists);
        }
    }

    if playlists.is_empty() {
        walk_music_browse_entries(root, 0, parent_thumb, &mut seen, &mut playlists);
    }

    playlists
}

fn entry_looks_like_track(entry: &serde_json::Value) -> bool {
    let entry_type = entry["_type"].as_str().unwrap_or("");
    entry_type == "video" || entry_type == "url" || entry["duration"].is_number()
}

fn push_album_track_entry(
    entry: &serde_json::Value,
    seen: &mut HashSet<String>,
    out: &mut Vec<serde_json::Value>,
) {
    if !entry_looks_like_track(entry) {
        return;
    }
    let raw_id = entry["id"].as_str().unwrap_or("");
    let url = resolve_music_entry_url(entry, raw_id);
    let key = if url.is_empty() {
        raw_id.to_string()
    } else {
        url
    };
    if key.is_empty() || !seen.insert(key) {
        return;
    }
    out.push(entry.clone());
}

fn walk_album_track_entries(
    value: &serde_json::Value,
    depth: u32,
    seen: &mut HashSet<String>,
    out: &mut Vec<serde_json::Value>,
) {
    if depth > 6 {
        return;
    }
    if let Some(arr) = value.get("entries").and_then(|v| v.as_array()) {
        for entry in arr {
            push_album_track_entry(entry, seen, out);
            walk_album_track_entries(entry, depth + 1, seen, out);
        }
    }
}

pub(super) fn collect_album_track_entries(root: &serde_json::Value) -> Vec<serde_json::Value> {
    let mut out = Vec::new();
    let mut seen = HashSet::new();

    if let Some(entries) = root["entries"].as_array() {
        for entry in entries {
            push_album_track_entry(entry, &mut seen, &mut out);
        }
    }
    if out.is_empty() {
        walk_album_track_entries(root, 0, &mut seen, &mut out);
    }
    out
}

/// Stable id for the UI: prefer unique url; channel ids repeat across artist tabs.
pub(super) fn stable_music_entry_id(entry: &serde_json::Value, id: &str, entry_url: &str) -> String {
    let url = entry_url.trim();
    if !url.is_empty() {
        return url.to_string();
    }
    if !id.is_empty() && !is_youtube_channel_id(id) {
        return id.to_string();
    }
    let title = entry["title"].as_str().unwrap_or("").trim();
    if !title.is_empty() {
        return format!("{}::{}", id, title);
    }
    id.to_string()
}

#[cfg(test)]
mod music_browse_tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn normalize_thumbnail_url_protocol_relative() {
        assert_eq!(
            normalize_thumbnail_url("//i.ytimg.com/vi/abc/hqdefault.jpg").as_deref(),
            Some("https://i.ytimg.com/vi/abc/mqdefault.jpg")
        );
    }

    #[test]
    fn best_thumbnail_url_uses_thumbnails_array_and_normalizes() {
        let entry = json!({
            "thumbnails": [{ "url": "//i.ytimg.com/vi/abc/hqdefault.jpg" }]
        });
        assert_eq!(
            best_thumbnail_url(&entry).as_deref(),
            Some("https://i.ytimg.com/vi/abc/mqdefault.jpg")
        );
    }

    #[test]
    fn thumbnail_from_thumbnails_array_prefers_signed_s_p_art_over_bare_maxres() {
        let arr = vec![
            json!({
                "url": "https://i9.ytimg.com/s_p/OLAK5uy_test/mqdefault.jpg?sqp=x&rs=y",
                "width": 180,
                "height": 180,
            }),
            json!({
                "url": "https://i9.ytimg.com/s_p/OLAK5uy_test/sddefault.jpg?sqp=x&rs=y",
                "width": 640,
                "height": 640,
            }),
            json!({
                "url": "https://i9.ytimg.com/s_p/OLAK5uy_test/maxresdefault.jpg",
                "width": 1200,
                "height": 1200,
            }),
        ];
        let picked = thumbnail_from_thumbnails_array(&arr).expect("pick");
        assert!(picked.contains("sddefault"));
        assert!(picked.contains('?'));
    }

    #[test]
    fn resolve_music_entry_url_channel_tab_from_title() {
        let shorts = json!({ "title": "Shorts" });
        assert_eq!(
            resolve_music_entry_url(&shorts, "UCfM3zsQsOnfWNUppiycmBuw"),
            "https://www.youtube.com/channel/UCfM3zsQsOnfWNUppiycmBuw/shorts"
        );
        let live = json!({ "title": "Live" });
        assert_eq!(
            resolve_music_entry_url(&live, "UCfM3zsQsOnfWNUppiycmBuw"),
            "https://www.youtube.com/channel/UCfM3zsQsOnfWNUppiycmBuw/live"
        );
    }

    #[test]
    fn resolve_music_entry_url_uu_playlist() {
        let entry = json!({ "title": "Uploads" });
        assert_eq!(
            resolve_music_entry_url(&entry, "UUfM3zsQsOnfWNUppiycmBuw"),
            "https://music.youtube.com/playlist?list=UUfM3zsQsOnfWNUppiycmBuw"
        );
    }

    #[test]
    fn normalize_thumbnail_url_rejects_playlist_page_urls() {
        assert!(normalize_thumbnail_url(
            "https://www.youtube.com/playlist?list=UCfM3zsQsOnfWNUppiycmBuw"
        )
        .is_none());
        assert!(normalize_thumbnail_url("https://i.ytimg.com/vi/abc/hqdefault.jpg").is_some());
    }

    #[test]
    fn resolve_music_entry_url_mpad_browse() {
        let entry = json!({ "title": "The Eminem Show" });
        assert_eq!(
            resolve_music_entry_url(&entry, "MPADUCedvOgsKFzcK3hA5taf3KoQ"),
            "https://music.youtube.com/browse/MPADUCedvOgsKFzcK3hA5taf3KoQ"
        );
    }

    #[test]
    fn should_exclude_channel_tab_entries() {
        let videos = json!({
            "_type": "playlist",
            "id": "UUabc123",
            "title": "Videos",
            "playlist_count": 320
        });
        assert!(!should_include_music_browse_entry(
            &videos,
            "https://music.youtube.com/playlist?list=UUabc123"
        ));

        let shorts = json!({
            "_type": "playlist",
            "id": "UCabc123",
            "title": "Shorts",
            "playlist_count": 40
        });
        assert!(!should_include_music_browse_entry(
            &shorts,
            "https://www.youtube.com/channel/UCabc123/shorts"
        ));

        let album = json!({
            "_type": "url_transparent",
            "id": "MPADUCedvOgsKFzcK3hA5taf3KoQ",
            "title": "The Eminem Show",
            "playlist_count": 20
        });
        assert!(should_include_music_browse_entry(
            &album,
            "https://music.youtube.com/browse/MPADUCedvOgsKFzcK3hA5taf3KoQ"
        ));
    }

    #[test]
    fn is_music_album_browse_url_detects_mpad() {
        assert!(is_music_album_browse_url(
            "https://music.youtube.com/browse/MPADUCedvOgsKFzcK3hA5taf3KoQ"
        ));
        assert!(!is_music_album_browse_url(
            "https://music.youtube.com/@Eminem"
        ));
    }
}
