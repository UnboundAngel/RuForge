use std::path::Path;

use crate::commands::musicmeta::{
    clean_music_title, normalize_identity_token, read_sidecar as read_musicmeta_sidecar,
    sidecar_path_for as musicmeta_sidecar_path, MusicMetaSidecarDto,
};
use crate::utils::resolve_info_json_path;

use super::{non_empty, probe_duration, LyricsQuery};

/// Undo common yt-dlp Windows filename sanitization before LRCLIB query strings.
/// `normalize_identity_token` only strips non-ascii-alnum to spaces; it does not fold.
pub(super) fn fold_query_text(raw: &str) -> String {
    raw.chars()
        .map(|c| match c {
            '\u{FF02}' | '\u{201C}' | '\u{201D}' => '"',
            '\u{FF07}' | '\u{2018}' | '\u{2019}' => '\'',
            '\u{29F8}' | '\u{FF0F}' => '/',
            '\u{29F9}' | '\u{FF3C}' => '\\',
            '\u{FF1A}' => ':',
            '\u{FF1F}' => '?',
            '\u{FF0A}' => '*',
            '\u{FF5C}' => '|',
            '\u{FF1C}' => '<',
            '\u{FF1E}' => '>',
            c => c,
        })
        .collect()
}

fn resolve_duration(media: &Path) -> Option<f64> {
    probe_duration(media).secs
}

fn artist_from_stem(stem: &str) -> Option<String> {
    stem.find(" - ")
        .map(|i| stem[..i].trim().to_string())
        .filter(|s| !s.is_empty())
}

fn title_from_stem(stem: &str) -> String {
    if let Some(i) = stem.find(" - ") {
        let t = stem[i + 3..].trim();
        if !t.is_empty() {
            return clean_music_title(t);
        }
    }
    clean_music_title(stem)
}

fn read_info_identity(parent: &Path, stem: &str) -> (Option<String>, Option<String>, Option<String>) {
    let Some(info_path) = resolve_info_json_path(parent, stem) else {
        return (None, None, None);
    };
    let Ok(txt) = std::fs::read_to_string(&info_path) else {
        return (None, None, None);
    };
    let Ok(j) = serde_json::from_str::<serde_json::Value>(&txt) else {
        return (None, None, None);
    };
    let title = j["title"]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(clean_music_title);
    let artist = j["artist"]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from)
        .or_else(|| {
            j["uploader"]
                .as_str()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(String::from)
        })
        .or_else(|| {
            j["creator"]
                .as_str()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(String::from)
        });
    let album = j["album"]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from);
    (artist, title, album)
}

fn read_tag_identity(media: &Path) -> (Option<String>, Option<String>, Option<String>, Option<String>) {
    if !media.is_file() {
        return (None, None, None, None);
    }
    use lofty::prelude::*;
    use lofty::probe::Probe;

    let Ok(tagged) = Probe::open(media).and_then(|p| p.read()) else {
        return (None, None, None, None);
    };
    let Some(tag) = tagged.primary_tag().or_else(|| tagged.first_tag()) else {
        return (None, None, None, None);
    };
    let artist = tag
        .artist()
        .map(|s| s.to_string())
        .filter(|s| !s.is_empty());
    let album_artist = tag
        .get_string(&lofty::tag::ItemKey::AlbumArtist)
        .map(String::from)
        .filter(|s| !s.is_empty());
    let title = tag
        .title()
        .map(|s| s.to_string())
        .filter(|s| !s.is_empty())
        .map(|s| clean_music_title(&s));
    let album = tag.album().map(|s| s.to_string()).filter(|s| !s.is_empty());
    (artist, album_artist, title, album)
}

fn read_info_album_artist(parent: &Path, stem: &str) -> Option<String> {
    let info_path = resolve_info_json_path(parent, stem)?;
    let txt = std::fs::read_to_string(&info_path).ok()?;
    let j: serde_json::Value = serde_json::from_str(&txt).ok()?;
    j["album_artist"]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from)
        .or_else(|| {
            j["channel"]
                .as_str()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(String::from)
        })
}

/// Same resolution order as gallery `MediaFile.artist` / `albumArtist` (tags → info → stem).
fn media_file_artist_fields(
    media: &Path,
    parent: &Path,
    stem: &str,
) -> (Option<String>, Option<String>, Option<String>, Option<String>) {
    let (tag_artist, tag_album_artist, tag_title, tag_album) = read_tag_identity(media);
    let (yt_artist, yt_title, yt_album) = read_info_identity(parent, stem);
    let yt_album_artist = read_info_album_artist(parent, stem);

    let artist = tag_artist
        .clone()
        .or(yt_artist)
        .or_else(|| artist_from_stem(stem));
    let album_artist = tag_album_artist.or(yt_album_artist);
    let title = tag_title
        .or(yt_title)
        .or_else(|| {
            let t = title_from_stem(stem);
            if t.is_empty() {
                None
            } else {
                Some(t)
            }
        });
    let album = tag_album.or(yt_album);
    (artist, album_artist, title, album)
}

fn query_from_musicmeta(meta: &MusicMetaSidecarDto) -> Option<(String, String, Option<String>)> {
    let artist = non_empty(meta.canonical_artist.as_deref())?;
    let title = non_empty(meta.canonical_title.as_deref())?;
    let album = non_empty(meta.canonical_album.as_deref());
    Some((artist, title, album))
}

fn query_fallback_pair(
    media: &Path,
    parent: &Path,
    stem: &str,
) -> Option<(String, String, Option<String>)> {
    let (artist, _album_artist, title, album) = media_file_artist_fields(media, parent, stem);
    let artist = artist?;
    let title = title.filter(|t| !t.is_empty())?;
    Some((artist, title, album))
}

/// Strip a leading `Artist - ` from title when the prefix matches `artist` under
/// `normalize_identity_token`.
fn strip_matching_artist_prefix(title: &str, artist: &str) -> Option<String> {
    let Some(i) = title.find(" - ") else {
        return None;
    };
    let prefix = title[..i].trim();
    let rest = title[i + 3..].trim();
    if rest.is_empty() {
        return None;
    }
    if normalize_identity_token(prefix) != normalize_identity_token(artist) {
        return None;
    }
    Some(rest.to_string())
}

/// Split title on the first ` - ` into (artist, title), ignoring any prior artist field.
fn split_title_artist_pair(title: &str) -> Option<(String, String)> {
    let Some(i) = title.find(" - ") else {
        return None;
    };
    let artist = title[..i].trim();
    let rest = title[i + 3..].trim();
    if artist.is_empty() || rest.is_empty() {
        return None;
    }
    Some((artist.to_string(), rest.to_string()))
}

fn push_unique_query(out: &mut Vec<LyricsQuery>, q: LyricsQuery) {
    let dup = out.iter().any(|existing| {
        existing.artist.eq_ignore_ascii_case(&q.artist)
            && existing.title.eq_ignore_ascii_case(&q.title)
    });
    if !dup {
        out.push(q);
    }
}

/// First credited artist for LRCLIB queries. Same separators as `primaryArtist` in
/// `musicArtist.ts`, plus `/` (LRCLIB often joins collabs with a slash).
pub(super) fn primary_query_artist(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let lower = trimmed.to_ascii_lowercase();
    let mut cut = trimmed.len();

    for (i, ch) in trimmed.char_indices() {
        if ch == ',' || ch == '&' || ch == '/' {
            cut = cut.min(i);
            break;
        }
    }

    let bytes = lower.as_bytes();
    let mut i = 0usize;
    while i < bytes.len() {
        if bytes[i].is_ascii_whitespace() {
            let start = i;
            while i < bytes.len() && bytes[i].is_ascii_whitespace() {
                i += 1;
            }
            let rest = &lower[i..];
            let sep = if rest.starts_with("feat.") || rest.starts_with("feat ") {
                Some(if rest.starts_with("feat.") { 5 } else { 4 })
            } else if rest.starts_with("ft.") || rest.starts_with("ft ") {
                Some(if rest.starts_with("ft.") { 3 } else { 2 })
            } else if rest.starts_with('x')
                && rest.len() > 1
                && rest.as_bytes()[1].is_ascii_whitespace()
            {
                Some(1)
            } else {
                None
            };
            if let Some(sep_len) = sep {
                let after = i + sep_len;
                if after < bytes.len() && bytes[after].is_ascii_whitespace() {
                    cut = cut.min(start);
                    break;
                }
            }
            continue;
        }
        i += 1;
    }

    trimmed[..cut].trim().to_string()
}

fn push_artist_title_variants(
    out: &mut Vec<LyricsQuery>,
    artist: &str,
    title: &str,
    album: &Option<String>,
    duration: Option<f64>,
    identity: &'static str,
) {
    push_unique_query(
        out,
        LyricsQuery {
            artist: artist.to_string(),
            title: title.to_string(),
            album: album.clone(),
            duration,
            identity,
            candidate_index: 0,
        },
    );

    if let Some(stripped) = strip_matching_artist_prefix(title, artist) {
        push_unique_query(
            out,
            LyricsQuery {
                artist: artist.to_string(),
                title: stripped,
                album: album.clone(),
                duration,
                identity,
                candidate_index: 0,
            },
        );
    }

    if let Some((split_artist, split_title)) = split_title_artist_pair(title) {
        let split_primary = primary_query_artist(&split_artist);
        push_unique_query(
            out,
            LyricsQuery {
                artist: split_artist.clone(),
                title: split_title.clone(),
                album: album.clone(),
                duration,
                identity,
                candidate_index: 0,
            },
        );
        if !split_primary.is_empty() && !split_primary.eq_ignore_ascii_case(&split_artist) {
            push_unique_query(
                out,
                LyricsQuery {
                    artist: split_primary,
                    title: split_title,
                    album: album.clone(),
                    duration,
                    identity,
                    candidate_index: 0,
                },
            );
        }
    }
}

/// Expand one artist/title pair into the LRCLIB candidate chain:
/// raw pair, strip matching artist prefix, title-split, then primary-artist variants.
pub(super) fn expand_query_candidates(
    artist: String,
    title: String,
    album: Option<String>,
    duration: Option<f64>,
    identity: &'static str,
    start_index: usize,
) -> Vec<LyricsQuery> {
    let artist = fold_query_text(&artist);
    let title = fold_query_text(&title);
    let album = album.map(|a| fold_query_text(&a));
    let mut out = Vec::new();

    push_artist_title_variants(&mut out, &artist, &title, &album, duration, identity);

    let primary = primary_query_artist(&artist);
    if !primary.is_empty() && !primary.eq_ignore_ascii_case(&artist) {
        push_artist_title_variants(&mut out, &primary, &title, &album, duration, identity);
    }

    for (i, q) in out.iter_mut().enumerate() {
        q.candidate_index = start_index + i;
    }
    out
}

pub(super) fn build_queries(media: &Path) -> Vec<LyricsQuery> {
    let Some(parent) = media.parent() else {
        return Vec::new();
    };
    let Some(stem) = media.file_stem().and_then(|s| s.to_str()) else {
        return Vec::new();
    };

    let duration = resolve_duration(media);
    let mut out = Vec::new();

    let musicmeta_path = musicmeta_sidecar_path(parent, stem);
    let meta = read_musicmeta_sidecar(&musicmeta_path);
    let canonical_pair = meta.as_ref().and_then(|m| query_from_musicmeta(m));

    if let Some((artist, title, album)) = canonical_pair.clone() {
        out.extend(expand_query_candidates(
            artist,
            title,
            album,
            duration,
            "canonical",
            0,
        ));
    }

    let (file_artist, file_album_artist, file_title, file_album) =
        media_file_artist_fields(media, parent, stem);
    let tag_title = canonical_pair
        .as_ref()
        .map(|(_, t, _)| t.clone())
        .or(file_title);
    let tag_album = canonical_pair
        .as_ref()
        .and_then(|(_, _, a)| a.clone())
        .or(file_album);

    if let (Some(artist), Some(title)) = (file_artist, tag_title.clone()) {
        let start = out.len();
        for q in expand_query_candidates(
            artist,
            title,
            tag_album.clone(),
            duration,
            "artist",
            start,
        ) {
            push_unique_query(&mut out, q);
        }
    }

    if let (Some(artist), Some(title)) = (file_album_artist, tag_title) {
        let start = out.len();
        for q in expand_query_candidates(
            artist,
            title,
            tag_album,
            duration,
            "album-artist",
            start,
        ) {
            push_unique_query(&mut out, q);
        }
    }

    if let Some((artist, title, album)) = query_fallback_pair(media, parent, stem) {
        let start = out.len();
        for q in expand_query_candidates(artist, title, album, duration, "fallback", start) {
            push_unique_query(&mut out, q);
        }
    }

    for (i, q) in out.iter_mut().enumerate() {
        q.candidate_index = i;
    }

    out
}
