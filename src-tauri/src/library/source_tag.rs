//! Silent "where did this come from" tag for downloaded media. Pure and std-only so
//! the test harness can compile it on its own.

/// Host of an http(s) URL, lowercased, without port, userinfo or a leading `www.`.
fn url_host(url: &str) -> Option<String> {
    let rest = url.trim().split_once("://")?.1;
    let authority = rest.split(['/', '?', '#']).next()?;
    let host = authority.rsplit('@').next()?;
    let host = host.split(':').next()?.trim().to_ascii_lowercase();
    if host.is_empty() {
        return None;
    }
    Some(host.strip_prefix("www.").map(String::from).unwrap_or(host))
}

fn tag_for_host(host: &str) -> Option<String> {
    let tag = match host {
        "music.youtube.com" => "youtube_music",
        "youtube.com" | "m.youtube.com" | "youtu.be" | "youtube-nocookie.com" => "youtube",
        "x.com" | "twitter.com" | "mobile.twitter.com" | "mobile.x.com" => "x",
        _ => return None,
    };
    Some(tag.to_string())
}

/// `original_url` (what the user pasted) beats `webpage_url` (yt-dlp rewrites music
/// links to www.youtube.com), which beats the extractor key. `has_sidecar` false
/// means a file RuForge never downloaded.
pub(crate) fn detect_source(
    original_url: Option<&str>,
    webpage_url: Option<&str>,
    extractor_key: Option<&str>,
    has_sidecar: bool,
) -> String {
    for url in [original_url, webpage_url].into_iter().flatten() {
        if let Some(tag) = url_host(url).as_deref().and_then(tag_for_host) {
            return tag;
        }
    }
    if let Some(key) = extractor_key.map(str::trim).filter(|k| !k.is_empty()) {
        let lower = key.to_ascii_lowercase();
        return match lower.as_str() {
            "twitter" => "x".to_string(),
            "youtubetab" | "youtubeplaylist" => "youtube".to_string(),
            "youtubemusic" | "youtubemusicalbum" => "youtube_music".to_string(),
            _ => lower,
        };
    }
    (if has_sidecar { "unknown" } else { "local" }).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn original_url_beats_rewritten_webpage_url() {
        let tag = detect_source(
            Some("https://music.youtube.com/watch?v=abc"),
            Some("https://www.youtube.com/watch?v=abc"),
            Some("Youtube"),
            true,
        );
        assert_eq!(tag, "youtube_music");
    }

    #[test]
    fn youtube_hosts() {
        for u in [
            "https://www.youtube.com/watch?v=a",
            "https://m.youtube.com/watch?v=a",
            "https://youtu.be/a",
        ] {
            assert_eq!(detect_source(None, Some(u), None, true), "youtube");
        }
    }

    #[test]
    fn x_hosts() {
        for u in [
            "https://x.com/u/status/1/video/1",
            "https://twitter.com/u/status/1",
            "https://mobile.twitter.com/u/status/1",
        ] {
            assert_eq!(detect_source(None, Some(u), Some("Twitter"), true), "x");
        }
    }

    #[test]
    fn lookalike_hosts_do_not_match() {
        assert_eq!(
            detect_source(Some("https://notyoutube.com/x"), None, Some("Generic"), true),
            "generic"
        );
        assert_eq!(
            detect_source(Some("https://x.com.evil.io/x"), None, None, true),
            "unknown"
        );
    }

    #[test]
    fn port_and_userinfo_are_ignored() {
        assert_eq!(url_host("https://user@www.YouTube.com:443/watch").as_deref(), Some("youtube.com"));
    }

    #[test]
    fn falls_back_to_extractor_key() {
        assert_eq!(detect_source(None, Some("https://www.tiktok.com/@a/video/1"), Some("TikTok"), true), "tiktok");
        assert_eq!(detect_source(None, None, Some("Twitter"), true), "x");
        assert_eq!(detect_source(None, None, Some("Soundcloud"), true), "soundcloud");
    }

    #[test]
    fn nothing_to_go_on() {
        assert_eq!(detect_source(None, None, None, true), "unknown");
        assert_eq!(detect_source(None, None, None, false), "local");
    }
}
