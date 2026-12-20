use serde_json::Value;
use tauri::AppHandle;

use crate::commands::downloader::run_ytdlp_json_validated_with_cookie_fallback;
use crate::commands::youtube_feed::{feed_item_from_entry, YoutubeFeedItem};
use media_engine::url::{validate_http_url, validate_ytdlp_search};
use percent_encoding::{utf8_percent_encode, NON_ALPHANUMERIC};

const GAME_VIDEO_SEARCH_DEFAULT: u32 = 20;
const GAME_VIDEO_SEARCH_MAX: u32 = 30;
/// Flat search results do not always give Shorts a /shorts/ url, so length catches the rest.
const SHORTS_MAX_SECS: f64 = 61.0;
/// YouTube results `sp`: Sort by Upload date + Upload date: This week (`CAI=` + `EgQIAhAB`).
const GAME_SEARCH_SP_UPLOAD_THIS_WEEK: &str = "CAISBAgCEAE";
/// YouTube results `sp`: Sort by Upload date + Upload date: This month (`CAI=` + `EgQIBBAB`).
const GAME_SEARCH_SP_UPLOAD_THIS_MONTH: &str = "CAISBAgEEAE";

fn game_video_search_term(game_name: &str, query: &str, limit: u32) -> String {
    let term = format!("{} {}", game_name.trim(), query.trim());
    format!("ytsearch{limit}:{}", term.trim())
}

fn game_video_search_phrase(game_name: &str, query: &str) -> Result<String, String> {
    let term = format!("{} {}", game_name.trim(), query.trim());
    let term = term.trim();
    if term.is_empty() || term.len() > 500 || term.chars().any(char::is_control) {
        return Err("Not a YouTube search".into());
    }
    Ok(term.to_string())
}

fn is_allowed_game_search_sp(sp: &str) -> bool {
    sp == GAME_SEARCH_SP_UPLOAD_THIS_WEEK || sp == GAME_SEARCH_SP_UPLOAD_THIS_MONTH
}

/// Results-page URL with a known `sp` filter. yt-dlp accepts these the same as `ytsearchN:`.
fn game_video_results_url(game_name: &str, query: &str, sp: &str) -> Result<String, String> {
    if !is_allowed_game_search_sp(sp) {
        return Err("Unsupported search filter".into());
    }
    let term = game_video_search_phrase(game_name, query)?;
    let encoded = utf8_percent_encode(&term, NON_ALPHANUMERIC);
    let url = format!("https://www.youtube.com/results?search_query={encoded}&sp={sp}");
    validate_http_url(&url).map_err(|e| e.message)
}

fn game_videos_from_root(root: &Value) -> Vec<YoutubeFeedItem> {
    let entries = root.get("entries").and_then(Value::as_array).map(Vec::as_slice).unwrap_or_default();
    let mut seen = std::collections::HashSet::new();
    entries
        .iter()
        .filter_map(feed_item_from_entry)
        .filter(|item| item.duration.map_or(true, |d| d >= SHORTS_MAX_SECS))
        .filter(|item| seen.insert(item.video_id.clone()))
        .collect()
}

/// YouTube search scoped to one game, for the Games detail view.
/// When `results_sp` is set, uses a results URL with that filter instead of `ytsearchN:`.
#[tauri::command]
pub async fn game_video_search(
    app: AppHandle,
    game_name: String,
    query: String,
    limit: Option<u32>,
    results_sp: Option<String>,
) -> Result<Vec<YoutubeFeedItem>, String> {
    let limit = limit.unwrap_or(GAME_VIDEO_SEARCH_DEFAULT).clamp(1, GAME_VIDEO_SEARCH_MAX);
    // Search results only carry "3 days ago" text; without this flag the "New this week" shelf has no dates to filter on.
    let mut prefix_args: Vec<String> = vec![
        "--flat-playlist".into(),
        "-J".into(),
        "--no-warnings".into(),
        "--extractor-args".into(),
        "youtubetab:approximate_date".into(),
    ];
    let search = if let Some(sp) = results_sp.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        prefix_args.push("--playlist-end".into());
        prefix_args.push(limit.to_string());
        game_video_results_url(&game_name, &query, sp)?
    } else {
        validate_ytdlp_search(&game_video_search_term(&game_name, &query, limit))
            .map_err(|e| e.message)?
    };
    let root =
        run_ytdlp_json_validated_with_cookie_fallback(&app, prefix_args, search, None, None, "game video search")
            .await?;
    Ok(game_videos_from_root(&root))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn game_search_prefixes_the_game_and_drops_short_videos() {
        assert_eq!(game_video_search_term(" Hades ", " boss guide ", 20), "ytsearch20:Hades boss guide");
        assert_eq!(game_video_search_term("Hades", "", 5), "ytsearch5:Hades");
        let root = json!({
            "entries": [
                { "id": "aaaaaaaaaaa", "url": "https://www.youtube.com/watch?v=aaaaaaaaaaa", "title": "Long", "duration": 600.0 },
                { "id": "bbbbbbbbbbb", "url": "https://www.youtube.com/watch?v=bbbbbbbbbbb", "title": "Short", "duration": 45.0 },
                { "id": "ccccccccccc", "url": "https://www.youtube.com/watch?v=ccccccccccc", "title": "Edge", "duration": 60.0 },
                { "id": "ddddddddddd", "url": "https://www.youtube.com/watch?v=ddddddddddd", "title": "Upcoming", "live_status": "is_upcoming" },
            ],
        });
        let ids: Vec<String> = game_videos_from_root(&root).into_iter().map(|v| v.video_id).collect();
        assert_eq!(ids, vec!["aaaaaaaaaaa".to_string()]);
    }

    #[test]
    fn game_search_results_url_uses_upload_date_week_and_month_sp() {
        let week = game_video_results_url("Minecraft", "", GAME_SEARCH_SP_UPLOAD_THIS_WEEK).expect("url");
        assert_eq!(
            week,
            "https://www.youtube.com/results?search_query=Minecraft&sp=CAISBAgCEAE"
        );
        let month = game_video_results_url("Minecraft", "", GAME_SEARCH_SP_UPLOAD_THIS_MONTH).expect("url");
        assert_eq!(
            month,
            "https://www.youtube.com/results?search_query=Minecraft&sp=CAISBAgEEAE"
        );
        let with_query = game_video_results_url("Hades", "boss", GAME_SEARCH_SP_UPLOAD_THIS_WEEK).expect("url");
        assert!(with_query.contains("search_query=Hades%20boss"));
        assert!(with_query.ends_with("&sp=CAISBAgCEAE"));
        assert!(game_video_results_url("Minecraft", "", "CAI=").is_err());
        assert!(game_video_results_url("  ", "", GAME_SEARCH_SP_UPLOAD_THIS_WEEK).is_err());
    }
}
