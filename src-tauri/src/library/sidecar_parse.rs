//! Pure derivations from yt-dlp `.info.json`, `.musicmeta.json` and embedded tags.
//! `sidecar_index` memoizes their output; nothing here caches.

use serde::{Deserialize, Serialize};

use crate::commands::gallery::Chapter;

use super::source_tag::detect_source;

/// Canonical identity fields from a `{stem}.musicmeta.json` sidecar.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub(crate) struct CanonicalMeta {
    pub artist: Option<String>,
    pub album: Option<String>,
    pub title: Option<String>,
    pub year: Option<u32>,
    pub mb_release_id: Option<String>,
    pub match_confidence: Option<u32>,
}

pub(crate) fn read_canonical_meta(parent: &std::path::Path, stem: &str) -> CanonicalMeta {
    let empty = CanonicalMeta {
        artist: None,
        album: None,
        title: None,
        year: None,
        mb_release_id: None,
        match_confidence: None,
    };
    let sidecar = parent.join(format!("{stem}.musicmeta.json"));
    if !sidecar.is_file() {
        return empty;
    }
    let Ok(content) = std::fs::read_to_string(&sidecar) else { return empty; };
    let Ok(json) = serde_json::from_str::<serde_json::Value>(&content) else { return empty; };

    CanonicalMeta {
        artist: json["canonicalArtist"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from),
        album: json["canonicalAlbum"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from),
        title: json["canonicalTitle"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from),
        year: json["year"].as_u64().map(|y| y as u32),
        mb_release_id: json["mbReleaseId"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from),
        match_confidence: json["matchConfidence"].as_u64().map(|c| c as u32),
    }
}

fn source_id_from_ytdlp_info(json: &serde_json::Value) -> Option<String> {
    json["id"]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from)
}

/// Sort, fix end times, drop invalid rows. Returns None if fewer than two chapters.
fn normalize_ytdlp_chapters(raw: Vec<Chapter>, duration: f64) -> Option<Vec<Chapter>> {
    let mut out: Vec<Chapter> = raw
        .into_iter()
        .filter(|c| c.start_time.is_finite() && c.start_time >= 0.0)
        .collect();
    if out.is_empty() {
        return None;
    }
    out.sort_by(|a, b| {
        a.start_time
            .partial_cmp(&b.start_time)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    let dur = if duration.is_finite() && duration > 0.0 {
        duration
    } else {
        0.0
    };
    let n = out.len();
    for i in 0..n {
        let next_start = if i + 1 < n {
            out[i + 1].start_time
        } else {
            dur
        };
        let end = out[i].end_time;
        if !end.is_finite() || end <= out[i].start_time {
            out[i].end_time = if next_start > out[i].start_time {
                next_start
            } else if dur > out[i].start_time {
                dur
            } else {
                out[i].start_time + 1.0
            };
        } else if dur > 0.0 && out[i].end_time > dur {
            out[i].end_time = dur;
        }
        if out[i].title.trim().is_empty() {
            out[i].title = "Chapter".to_string();
        }
    }
    if out.len() < 2 {
        return None;
    }
    Some(out)
}

/// Everything the library reads out of one parsed yt-dlp `.info.json`.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub(crate) struct InfoFields {
    pub duration: f64,
    pub chapters: Option<Vec<Chapter>>,
    pub metadata_title: Option<String>,
    pub download_metadata_hint: Option<String>,
    pub source_url: Option<String>,
    pub source_id: Option<String>,
    pub playlist_index: Option<u32>,
    pub source: Option<String>,
}

pub(crate) fn info_fields_from_json(json: &serde_json::Value) -> InfoFields {
    let duration = json["duration"]
        .as_f64()
        .or_else(|| json["duration"].as_u64().map(|u| u as f64))
        .or_else(|| json["duration"].as_i64().map(|i| i as f64))
        .filter(|d| d.is_finite() && *d >= 0.0)
        .unwrap_or(0.0);
    let raw_chapters: Vec<Chapter> = json["chapters"]
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(|c| {
                    let start = c["start_time"]
                        .as_f64()
                        .or_else(|| c["start_time"].as_u64().map(|u| u as f64))
                        .or_else(|| c["start_time"].as_i64().map(|i| i as f64))?;
                    if !start.is_finite() || start < 0.0 {
                        return None;
                    }
                    let end = c["end_time"]
                        .as_f64()
                        .or_else(|| c["end_time"].as_u64().map(|u| u as f64))
                        .or_else(|| c["end_time"].as_i64().map(|i| i as f64))
                        .unwrap_or(0.0);
                    Some(Chapter {
                        title: c["title"].as_str().unwrap_or("Chapter").to_string(),
                        start_time: start,
                        end_time: end,
                    })
                })
                .collect()
        })
        .unwrap_or_default();
    InfoFields {
        duration,
        chapters: normalize_ytdlp_chapters(raw_chapters, duration),
        metadata_title: json["title"]
            .as_str()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from),
        download_metadata_hint: download_metadata_hint_from_ytdlp_info(json),
        source_url: json["webpage_url"].as_str().map(String::from),
        source_id: source_id_from_ytdlp_info(json),
        playlist_index: json["playlist_index"]
            .as_u64()
            .or_else(|| json["playlist_index"].as_i64().map(|i| i as u64))
            .map(|u| u as u32)
            .filter(|&n| n > 0),
        source: Some(detect_source(
            json["original_url"].as_str(),
            json["webpage_url"].as_str(),
            json["extractor_key"].as_str().or_else(|| json["extractor"].as_str()),
            true,
        )),
    }
}

pub(crate) fn read_info_json(path: &std::path::Path) -> Option<serde_json::Value> {
    std::fs::read_to_string(path)
        .ok()
        .and_then(|content| serde_json::from_str::<serde_json::Value>(&content).ok())
}

/// Lightweight tuple reader for callers that only need a few identity fields.
pub(crate) fn ytdlp_sidecar_metadata(
    info_json_path: &std::path::Path,
) -> (
    f64,
    Option<Vec<Chapter>>,
    Option<String>,
    Option<String>,
    Option<String>,
    Option<String>,
    Option<u32>,
) {
    let f = read_info_json(info_json_path)
        .map(|json| info_fields_from_json(&json))
        .unwrap_or_default();
    (
        f.duration,
        f.chapters,
        f.metadata_title,
        f.download_metadata_hint,
        f.source_url,
        f.source_id,
        f.playlist_index,
    )
}

/// Music metadata container extracted from embedded tags + fallbacks.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub(crate) struct MusicMeta {
    pub artist: Option<String>,
    pub album: Option<String>,
    pub album_artist: Option<String>,
    pub track_no: Option<u32>,
    pub embedded_cover_path: Option<String>,
}

/// Extract music metadata for audio-only files.
/// Resolution order: embedded tags (lofty) -> yt-dlp .info.json -> filename heuristic.
pub(crate) fn extract_music_meta(
    file_path: &std::path::Path,
    info_json_value: Option<&serde_json::Value>,
    thumb_dir: &std::path::Path,
    stem: &str,
) -> MusicMeta {
    use lofty::prelude::*;
    use lofty::probe::Probe;

    let mut artist: Option<String> = None;
    let mut album: Option<String> = None;
    let mut album_artist: Option<String> = None;
    let mut track_no: Option<u32> = None;
    let mut embedded_cover_path: Option<String> = None;

    // Try reading embedded tags via lofty.
    if let Ok(tagged) = Probe::open(file_path).and_then(|p| p.read()) {
        if let Some(tag) = tagged.primary_tag().or_else(|| tagged.first_tag()) {
            use lofty::tag::Accessor;
            if let Some(v) = tag.artist().map(|s| s.to_string()).filter(|s| !s.is_empty()) {
                artist = Some(v);
            }
            if let Some(v) = tag.album().map(|s| s.to_string()).filter(|s| !s.is_empty()) {
                album = Some(v);
            }
            if let Some(v) = tag.get_string(&lofty::tag::ItemKey::AlbumArtist).map(String::from).filter(|s| !s.is_empty()) {
                album_artist = Some(v);
            }
            if let Some(n) = tag.track() {
                track_no = Some(n);
            }

            // Extract embedded cover art: write to .ruforge_thumbs/{stem}/music_cover.jpg once.
            if let Some(picture) = tag.pictures().first() {
                let cover_path = thumb_dir.join(stem).join("music_cover.jpg");
                if !cover_path.is_file() {
                    if let Some(parent) = cover_path.parent() {
                        let _ = std::fs::create_dir_all(parent);
                    }
                    let _ = std::fs::write(&cover_path, picture.data());
                }
                if cover_path.is_file() {
                    embedded_cover_path = Some(cover_path.to_string_lossy().to_string());
                }
            }
        }
    }

    // Fill gaps from .info.json (uploader -> artist, channel -> album_artist).
    if let Some(json) = info_json_value {
        if artist.is_none() {
            artist = json["artist"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from)
                .or_else(|| json["uploader"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from))
                .or_else(|| json["creator"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from));
        }
        if album.is_none() {
            album = json["album"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from);
        }
        if album_artist.is_none() {
            album_artist = json["album_artist"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from)
                .or_else(|| json["channel"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from));
        }
    }

    // Filename heuristic: "Artist - Title.ext" -> artist from stem prefix.
    if artist.is_none() {
        let stem_str = stem;
        if let Some(dash_pos) = stem_str.find(" - ") {
            let candidate = stem_str[..dash_pos].trim();
            if !candidate.is_empty() {
                artist = Some(candidate.to_string());
            }
        }
    }

    MusicMeta { artist, album, album_artist, track_no, embedded_cover_path }
}

fn download_metadata_hint_from_ytdlp_info(json: &serde_json::Value) -> Option<String> {
    let v_part = yt_dlp_codec_token(json.get("vcodec"));
    let a_part = yt_dlp_codec_token(json.get("acodec"));
    let codec = match (&v_part, &a_part) {
        (Some(v), Some(a)) => format!("{} + {}", v, a),
        (Some(v), None) => v.clone(),
        (None, Some(a)) => a.clone(),
        (None, None) => String::new(),
    };

    let bit = bitrate_hint_from_ytdlp_root(json).map(|kb| format!("~{} kb/s", kb));

    match (!codec.is_empty(), bit) {
        (true, Some(b)) => Some(format!("{} · {}", codec, b)),
        (true, None) => Some(codec),
        (false, Some(b)) => Some(b),
        _ => None,
    }
}

fn bitrate_hint_from_ytdlp_root(json: &serde_json::Value) -> Option<u32> {
    for key in ["tbr", "abr", "vbr"] {
        if let Some(b) = bitrate_kbps_from_ytdlp_value(json.get(key)) {
            return Some(b);
        }
    }
    None
}

fn bitrate_kbps_from_ytdlp_value(v: Option<&serde_json::Value>) -> Option<u32> {
    let json = v?;
    let n = json
        .as_f64()
        .or_else(|| json.as_u64().map(|u| u as f64))
        .or_else(|| json.as_i64().map(|i| i as f64))?;
    if !n.is_finite() || n <= 0.0 {
        return None;
    }
    let kb = n.round().clamp(1.0, 999_999.0) as u32;
    Some(kb)
}

fn yt_dlp_codec_token(raw: Option<&serde_json::Value>) -> Option<String> {
    let s = raw?.as_str()?.trim();
    if s.is_empty() || s.eq_ignore_ascii_case("none") {
        return None;
    }
    let s = if s.len() > 48 {
        format!("{}…", &s[..47])
    } else {
        s.to_string()
    };
    Some(s)
}
