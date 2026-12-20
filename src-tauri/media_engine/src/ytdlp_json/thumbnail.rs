//! Picks a usable thumbnail URL out of one yt-dlp entry.

use serde_json::Value;

pub(super) fn ytdlp_entry_thumbnail(entry: &Value) -> String {
    best_thumbnail_url(entry).unwrap_or_default()
}

fn best_thumbnail_url(entry: &Value) -> Option<String> {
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
        Some(normalized)
    } else {
        None
    }
}

fn thumbnail_area(t: &Value) -> u64 {
    let w = t.get("width").and_then(|v| v.as_u64()).unwrap_or(0);
    let h = t.get("height").and_then(|v| v.as_u64()).unwrap_or(0);
    w.saturating_mul(h)
}

fn thumbnail_from_thumbnails_array(arr: &[Value]) -> Option<String> {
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
