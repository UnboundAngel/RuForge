use discord_rich_presence::activity::{
    Activity, ActivityType, Assets, Button, StatusDisplayType, Timestamps,
};
use serde::Deserialize;

use crate::youtube_id::is_video_id;

/// Discord drops the whole SET_ACTIVITY when one text field is outside 2..=128 chars,
/// and the IPC crate never reads the reply, so one long title would fail silently.
const TEXT_MIN: usize = 2;
const TEXT_MAX: usize = 128;
const IMAGE_URL_MAX: usize = 256;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum DiscordActivityKind {
    Playing,
    Listening,
    Watching,
}

/// Which field the member list shows after "Listening to" / "Watching".
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum StatusLine {
    Name,
    State,
    Details,
}

/// What the main webview asks for. Untrusted: `PresenceActivity::from` checks every field.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscordActivityPayload {
    pub kind: DiscordActivityKind,
    pub details: Option<String>,
    pub state: Option<String>,
    pub start_timestamp: Option<i64>,
    pub end_timestamp: Option<i64>,
    /// Asks for a large image; Rust picks the album cover or the video thumbnail.
    pub show_cover: bool,
    pub mb_release_id: Option<String>,
    pub large_text: Option<String>,
    pub youtube_id: Option<String>,
    pub status_line: StatusLine,
}

/// A checked payload. The worker compares these to skip sends Discord already shows.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PresenceActivity {
    kind: DiscordActivityKind,
    details: Option<String>,
    state: Option<String>,
    start: Option<i64>,
    end: Option<i64>,
    large_image: Option<String>,
    large_text: Option<String>,
    watch_url: Option<String>,
    status_line: StatusLine,
    thumbnail: Option<String>,
    release_id: Option<String>,
}

fn text(raw: Option<String>) -> Option<String> {
    let t = raw?;
    let t = t.trim();
    let n = t.chars().count();
    if n < TEXT_MIN {
        return None;
    }
    if n <= TEXT_MAX {
        return Some(t.to_string());
    }
    let mut cut: String = t.chars().take(TEXT_MAX - 1).collect();
    cut.push('\u{2026}');
    Some(cut)
}

pub(super) fn is_archive_host(url: &url::Url) -> bool {
    url.scheme() == "https"
        && url
            .host_str()
            .is_some_and(|h| h == "archive.org" || h.ends_with(".archive.org"))
}

/// Only the two public catalogues RuForge links art from: YouTube thumbnails and
/// Cover Art Archive. Anything else would let a page put any image on the user's profile.
fn image_url(raw: &str) -> Option<String> {
    if raw.len() > IMAGE_URL_MAX {
        return None;
    }
    let url = url::Url::parse(raw).ok()?;
    let youtube = url.scheme() == "https" && url.host_str() == Some("i.ytimg.com");
    (youtube || is_archive_host(&url)).then(|| url.to_string())
}

pub(super) fn is_mbid(s: &str) -> bool {
    let b = s.as_bytes();
    b.len() == 36
        && b.iter().enumerate().all(|(i, c)| match i {
            8 | 13 | 18 | 23 => *c == b'-',
            _ => c.is_ascii_hexdigit(),
        })
}

impl From<DiscordActivityPayload> for PresenceActivity {
    fn from(p: DiscordActivityPayload) -> Self {
        let details = text(p.details);
        let state = text(p.state);
        let video_id = p.youtube_id.filter(|id| is_video_id(id));
        let large_text = p.show_cover.then(|| text(p.large_text)).flatten();
        let watch_url = video_id
            .as_ref()
            .map(|id| format!("https://www.youtube.com/watch?v={id}"));
        // mqdefault is the one size every video has without letterbox bars.
        let thumbnail = video_id
            .filter(|_| p.show_cover)
            .map(|id| format!("https://i.ytimg.com/vi/{id}/mqdefault.jpg"));
        let release_id = p
            .mb_release_id
            .map(|id| id.trim().to_ascii_lowercase())
            .filter(|id| p.show_cover && is_mbid(id));
        let status_line = match p.status_line {
            StatusLine::State if state.is_none() => StatusLine::Name,
            StatusLine::Details if details.is_none() => StatusLine::Name,
            line => line,
        };
        Self {
            kind: p.kind,
            details,
            state,
            start: p.start_timestamp,
            end: p.end_timestamp,
            large_image: None,
            large_text,
            watch_url,
            status_line,
            thumbnail,
            release_id,
        }
    }
}

impl PresenceActivity {
    /// The album the card wants a cover for, when it has one.
    pub fn release_id(&self) -> Option<&str> {
        self.release_id.as_deref()
    }

    /// Fills the large image: the album cover when there is one, else the thumbnail.
    pub fn with_cover(&self, cover: Option<&str>) -> Self {
        let mut next = self.clone();
        next.large_image = cover
            .and_then(image_url)
            .or_else(|| self.thumbnail.clone());
        next
    }

    pub fn to_activity(&self) -> Activity<'_> {
        let (kind, label) = match self.kind {
            DiscordActivityKind::Playing => (ActivityType::Playing, "Watch on YouTube"),
            DiscordActivityKind::Listening => (ActivityType::Listening, "Listen on YouTube"),
            DiscordActivityKind::Watching => (ActivityType::Watching, "Watch on YouTube"),
        };
        let line = match self.status_line {
            StatusLine::Name => StatusDisplayType::Name,
            StatusLine::State => StatusDisplayType::State,
            StatusLine::Details => StatusDisplayType::Details,
        };
        let watch = self.watch_url.as_deref();
        let mut activity = Activity::new().activity_type(kind).status_display_type(line);
        if let Some(details) = &self.details {
            activity = activity.details(details.as_str());
            if let Some(url) = watch {
                activity = activity.details_url(url);
            }
        }
        if let Some(state) = &self.state {
            activity = activity.state(state.as_str());
        }
        if self.start.is_some() || self.end.is_some() {
            let mut ts = Timestamps::new();
            if let Some(start) = self.start {
                ts = ts.start(start);
            }
            if let Some(end) = self.end {
                ts = ts.end(end);
            }
            activity = activity.timestamps(ts);
        }
        if let Some(image) = &self.large_image {
            let mut assets = Assets::new().large_image(image.as_str());
            if let Some(text) = &self.large_text {
                assets = assets.large_text(text.as_str());
            }
            if let Some(url) = watch {
                assets = assets.large_url(url);
            }
            activity = activity.assets(assets);
        }
        if let Some(url) = watch {
            activity = activity.buttons(vec![Button::new(label, url)]);
        }
        activity
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn payload() -> DiscordActivityPayload {
        DiscordActivityPayload {
            kind: DiscordActivityKind::Listening,
            details: Some("Song".into()),
            state: Some("Artist".into()),
            start_timestamp: None,
            end_timestamp: None,
            show_cover: false,
            mb_release_id: None,
            large_text: Some("Album".into()),
            youtube_id: None,
            status_line: StatusLine::State,
        }
    }

    const MBID: &str = "9c8b1a52-3e47-4e0c-8f0a-5d2f6b7a1c3d";

    #[test]
    fn text_is_clamped_to_discord_limits() {
        assert_eq!(text(Some(" a ".into())), None);
        assert_eq!(text(Some(" ab ".into())), Some("ab".into()));
        let long = text(Some("x".repeat(300))).unwrap();
        assert_eq!(long.chars().count(), TEXT_MAX);
        assert!(long.ends_with('\u{2026}'));
    }

    #[test]
    fn only_catalogue_images_pass() {
        assert!(image_url("https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg").is_some());
        assert!(image_url("https://ia800.us.archive.org/1/items/x/front.jpg").is_some());
        assert!(image_url("http://i.ytimg.com/vi/x/mqdefault.jpg").is_none());
        assert!(image_url("https://evil.example/archive.org.jpg").is_none());
        assert!(image_url("https://notarchive.org/x.jpg").is_none());
        assert!(image_url("ruforge").is_none());
    }

    #[test]
    fn cover_falls_back_to_the_thumbnail_and_only_takes_archive_hosts() {
        let mut p = payload();
        p.show_cover = true;
        p.youtube_id = Some("dQw4w9WgXcQ".into());
        p.mb_release_id = Some(format!(" {} ", MBID.to_ascii_uppercase()));
        let a = PresenceActivity::from(p);
        assert_eq!(a.release_id(), Some(MBID));
        let thumb = "https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg";
        assert_eq!(a.large_image, None);
        assert_eq!(a.with_cover(None).large_image.as_deref(), Some(thumb));
        let album = "https://ia800.us.archive.org/1/items/x/front.jpg";
        assert_eq!(a.with_cover(Some(album)).large_image.as_deref(), Some(album));
        assert_eq!(a.with_cover(Some("https://evil.example/x.jpg")).large_image.as_deref(), Some(thumb));
        assert_eq!(a.large_text.as_deref(), Some("Album"));
    }

    #[test]
    fn covers_are_off_unless_asked_and_ids_are_checked() {
        let mut p = payload();
        p.youtube_id = Some("dQw4w9WgXcQ".into());
        p.mb_release_id = Some(MBID.into());
        let a = PresenceActivity::from(p);
        assert_eq!(a.release_id(), None);
        assert_eq!(a.with_cover(None).large_image, None);
        let mut p = payload();
        p.show_cover = true;
        p.mb_release_id = Some("not-an-id".into());
        assert_eq!(PresenceActivity::from(p).release_id(), None);
    }

    #[test]
    fn watch_link_needs_a_real_video_id() {
        let mut p = payload();
        p.youtube_id = Some("dQw4w9WgXcQ".into());
        let a = PresenceActivity::from(p);
        assert_eq!(a.watch_url.as_deref(), Some("https://www.youtube.com/watch?v=dQw4w9WgXcQ"));
        let mut p = payload();
        p.youtube_id = Some("x&list=evil".into());
        assert_eq!(PresenceActivity::from(p).watch_url, None);
    }

    #[test]
    fn hover_text_needs_an_image_and_status_line_a_field() {
        let a = PresenceActivity::from(payload());
        assert_eq!(a.large_text, None);
        let mut p = payload();
        p.state = None;
        assert_eq!(PresenceActivity::from(p).status_line, StatusLine::Name);
    }
}
