use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct YoutubeSourceMeta {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub channel: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub channel_id: Option<String>,
    #[serde(default)]
    pub channel_verified: bool,
    /// Unix seconds the video went public (not when it was downloaded).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub published_at: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub view_count: Option<u64>,
    /// The other name the creator goes by: a YouTube `@handle`, or the TikTok/Instagram half that
    /// `channel` did not take (those sites swap display name and handle between the two fields).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub handle: Option<String>,
    /// Recorded from a livestream (yt-dlp `was_live` / `live_status`).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub was_live: bool,
}

fn was_livestream(json: &serde_json::Value) -> bool {
    json["was_live"].as_bool().unwrap_or(false)
        || matches!(
            json["live_status"].as_str(),
            Some("was_live" | "post_live" | "is_live")
        )
}

fn non_empty_str(v: &serde_json::Value) -> Option<String> {
    v.as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from)
}

/// yt-dlp `upload_date` is a UTC `YYYYMMDD` day; noon keeps it on the same calendar day everywhere.
fn upload_date_to_unix(raw: &str) -> Option<i64> {
    let date = chrono::NaiveDate::parse_from_str(raw.trim(), "%Y%m%d").ok()?;
    Some(date.and_hms_opt(12, 0, 0)?.and_utc().timestamp())
}

fn creator_handle(json: &serde_json::Value) -> Option<String> {
    if let Some(id) = non_empty_str(&json["uploader_id"]).filter(|id| id.starts_with('@')) {
        return Some(id);
    }
    let uploader = non_empty_str(&json["uploader"])?;
    let channel = non_empty_str(&json["channel"])?;
    (uploader != channel).then_some(uploader)
}

pub(crate) fn youtube_source_meta(json: &serde_json::Value) -> Option<YoutubeSourceMeta> {
    let meta = YoutubeSourceMeta {
        channel: non_empty_str(&json["channel"]).or_else(|| non_empty_str(&json["uploader"])),
        channel_id: non_empty_str(&json["channel_id"]),
        channel_verified: json["channel_is_verified"].as_bool().unwrap_or(false),
        published_at: json["release_timestamp"]
            .as_i64()
            .or_else(|| json["timestamp"].as_i64())
            .or_else(|| json["upload_date"].as_str().and_then(upload_date_to_unix)),
        view_count: json["view_count"].as_u64(),
        handle: creator_handle(json),
        was_live: was_livestream(json),
    };
    (meta != YoutubeSourceMeta::default()).then_some(meta)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn youtube_meta_uses_publish_day_not_download_time() {
        let meta = youtube_source_meta(&serde_json::json!({
            "channel": "Dan Dingle",
            "channel_id": "UCY-PrcA-mjq3OhgsAH9C52A",
            "channel_is_verified": true,
            "upload_date": "20260422",
            "view_count": 130265,
        }))
        .expect("meta");
        assert_eq!(meta.channel.as_deref(), Some("Dan Dingle"));
        assert!(meta.channel_verified);
        assert_eq!(meta.published_at, Some(1_776_859_200));
        assert_eq!(meta.view_count, Some(130_265));
        assert!(!meta.was_live);
        assert_eq!(youtube_source_meta(&serde_json::json!({ "title": "local clip" })), None);
    }

    #[test]
    fn handle_is_the_creators_other_name() {
        let handle = |json: serde_json::Value| youtube_source_meta(&json).and_then(|m| m.handle);
        assert_eq!(handle(serde_json::json!({ "channel": "Tom", "uploader_id": "@tom" })).as_deref(), Some("@tom"));
        assert_eq!(handle(serde_json::json!({ "channel": "Khaby Lame", "uploader": "khaby.lame" })).as_deref(), Some("khaby.lame"));
        assert_eq!(handle(serde_json::json!({ "channel": "Tom", "uploader": "Tom", "uploader_id": "UC123" })), None);
    }

    #[test]
    fn youtube_meta_flags_recorded_livestreams() {
        let live = |extra: serde_json::Value| {
            let mut json = serde_json::json!({ "channel": "Streamer" });
            json.as_object_mut().unwrap().extend(extra.as_object().unwrap().clone());
            youtube_source_meta(&json).expect("meta").was_live
        };
        assert!(live(serde_json::json!({ "was_live": true })));
        assert!(live(serde_json::json!({ "live_status": "was_live" })));
        assert!(live(serde_json::json!({ "live_status": "post_live" })));
        assert!(!live(serde_json::json!({ "live_status": "not_live", "was_live": false })));
    }
}
