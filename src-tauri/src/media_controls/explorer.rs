//! The Explorer's YouTube player in the same media session. Its webviews have Chromium's media keys
//! off like every app webview, so the page reports through `explorer-media|report` and button
//! presses go back by eval: remote pages may not listen for app events.
//!
//! Everything here comes from a remote page. Only the Explorer webviews hold the capability, the
//! command checks the label and, for a report with content, the page host again (a clear needs
//! only the label), and every field is capped before it reaches the
//! shell. A cover is only ever a URL on YouTube's image hosts.

use serde::Deserialize;
use tauri::plugin::{Builder, TauriPlugin};
use tauri::{AppHandle, Manager, Url, Webview, Wry};

use super::{MediaControlAction, NowPlaying};

const EXPLORER_LABELS: &[&str] = &["explorer-view", "explorer-surface", "music-explore-view"];
const PAGE_HOSTS: &[&str] = &["www.youtube.com", "music.youtube.com"];
const IMAGE_HOSTS: &[&str] = &[
    "i.ytimg.com",
    "yt3.ggpht.com",
    "yt3.googleusercontent.com",
    "lh3.googleusercontent.com",
];
const IMAGE_HOST_SUFFIX: &str = ".ytimg.com";

const MAX_TEXT_CHARS: usize = 200;
const MAX_URL_LEN: usize = 2048;
const MAX_SECONDS: f64 = 48.0 * 3600.0;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PageReport {
    title: String,
    artist: String,
    artwork: Option<String>,
    playing: bool,
    muted: bool,
    position: f64,
    duration: f64,
    can_prev: bool,
    can_next: bool,
}

pub fn init() -> TauriPlugin<Wry> {
    Builder::new("explorer-media")
        .js_init_script(include_str!("explorer_bridge.js"))
        .invoke_handler(tauri::generate_handler![report])
        .build()
}

pub(crate) fn is_explorer_label(label: &str) -> bool {
    EXPLORER_LABELS.contains(&label)
}

#[tauri::command]
fn report(app: AppHandle, webview: Webview, state: Option<PageReport>) -> Result<(), String> {
    let label = webview.label().to_string();
    if !EXPLORER_LABELS.contains(&label.as_str()) {
        return Err("not an Explorer webview".into());
    }
    // A clear is always accepted: the pagehide report after navigating away arrives once the URL
    // already points elsewhere.
    if state.is_some() {
        let on_youtube = webview
            .url()
            .is_ok_and(|u| u.scheme() == "https" && u.host_str().is_some_and(|h| PAGE_HOSTS.contains(&h)));
        if !on_youtube {
            return Err("not a YouTube page".into());
        }
    }
    let audible = state.as_ref().is_some_and(|s| s.playing && !s.muted);
    super::submit(&app, label, state.and_then(sanitize), audible)
}

fn sanitize(r: PageReport) -> Option<NowPlaying> {
    let title = clean_text(&r.title);
    if title.is_empty() {
        return None;
    }
    let duration = clamp_seconds(r.duration);
    Some(NowPlaying {
        title,
        artist: clean_text(&r.artist),
        cover_path: None,
        cover_url: r.artwork.as_deref().and_then(image_url).map(crate::cover_bars::unbarred_thumbnail_url),
        playing: r.playing,
        muted: r.muted,
        position: clamp_seconds(r.position).min(duration),
        duration,
        can_prev: r.can_prev,
        can_next: r.can_next,
    })
}

fn clean_text(s: &str) -> String {
    let flat: String = s
        .chars()
        .map(|c| if c.is_control() { ' ' } else { c })
        .take(MAX_TEXT_CHARS)
        .collect();
    flat.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Live streams report an infinite duration; the session then shows no timeline.
fn clamp_seconds(v: f64) -> f64 {
    if v.is_finite() {
        v.clamp(0.0, MAX_SECONDS)
    } else {
        0.0
    }
}

fn image_url(raw: &str) -> Option<String> {
    if raw.len() > MAX_URL_LEN {
        return None;
    }
    let url = Url::parse(raw).ok()?;
    let host = url.host_str()?;
    let allowed_host = IMAGE_HOSTS.contains(&host) || host.ends_with(IMAGE_HOST_SUFFIX);
    let plain = url.scheme() == "https" && url.port().is_none() && url.username().is_empty() && url.password().is_none();
    (allowed_host && plain).then(|| url.to_string())
}

/// Runs a button press in the Explorer page. Returns false for any other owner.
pub(super) fn dispatch(app: &AppHandle, label: &str, action: &MediaControlAction) -> bool {
    if !EXPLORER_LABELS.contains(&label) {
        return false;
    }
    if let (Some(webview), Ok(json)) = (app.get_webview(label), serde_json::to_string(action)) {
        let _ = webview.eval(format!(
            "(function(){{try{{var f=window.__rfExplorerMediaAction;if(typeof f===\"function\")f({json});}}catch(e){{}}}})();"
        ));
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    fn report(artwork: &str) -> PageReport {
        PageReport {
            title: "  Song\u{0}\nTitle ".into(),
            artist: "x".repeat(500),
            artwork: Some(artwork.into()),
            playing: true,
            muted: false,
            position: f64::NAN,
            duration: f64::INFINITY,
            can_prev: false,
            can_next: true,
        }
    }

    #[test]
    fn text_is_flattened_and_capped() {
        let s = sanitize(report("https://i.ytimg.com/vi/a/hq.jpg")).unwrap();
        assert_eq!(s.title, "Song Title");
        assert_eq!(s.artist.chars().count(), MAX_TEXT_CHARS);
        assert_eq!((s.position, s.duration), (0.0, 0.0));
        assert_eq!(s.cover_url.as_deref(), Some("https://i.ytimg.com/vi/a/hq.jpg"));
    }

    #[test]
    fn only_youtube_image_hosts_pass() {
        for bad in [
            "http://i.ytimg.com/a.jpg",
            "https://evil.com/a.jpg",
            "https://i.ytimg.com.evil.com/a.jpg",
            "https://user@i.ytimg.com/a.jpg",
            "https://i.ytimg.com:8443/a.jpg",
            "file:///C:/a.jpg",
            "javascript:alert(1)",
        ] {
            assert!(image_url(bad).is_none(), "{bad}");
        }
        assert!(image_url("https://i9.ytimg.com/vi/a/b.jpg").is_some());
        assert!(image_url("https://lh3.googleusercontent.com/abc=w544").is_some());
    }

    #[test]
    fn empty_title_clears() {
        let mut r = report("");
        r.title = " \u{7} ".into();
        assert!(sanitize(r).is_none());
    }
}
