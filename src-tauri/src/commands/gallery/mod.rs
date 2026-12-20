use std::collections::{HashMap, HashSet};
use std::path::Path;

use serde::{Deserialize, Serialize};

use crate::library::sidecar_parse::ytdlp_sidecar_metadata;
use crate::library::youtube_meta::YoutubeSourceMeta;
use crate::utils::{is_media_ext, THUMB_DIR_NAME};

mod regroup;
mod scan;

pub use regroup::{regroup_playlist_downloads, RegroupPlaylistItem, RegroupPlaylistResult};
pub use scan::{build_gallery_entries_for_roots, scan_dir_for_neighbors, scan_gallery_dir};
pub(crate) use scan::{scan_media_file_direct, LIBRARY_MAX_VISITED};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Chapter {
    pub title: String,
    pub start_time: f64,
    pub end_time: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaFile {
    pub name: String,
    pub path: String,
    pub size: u64,
    pub created: u64,
    pub duration: f64,
    pub thumbnail_path: Option<String>,
    pub ruforge_poster_path: Option<String>,
    pub subtitle_path: Option<String>,
    pub chapters: Option<Vec<Chapter>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub download_metadata_hint: Option<String>,
    pub source_url: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub playlist_index: Option<u32>,
    /// Where the download came from: `youtube`, `youtube_music`, `x`, a lowercased extractor key, `local` or `unknown`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<String>,
    /// Artist tag (ID3 TPE1 / Vorbis ARTIST). Populated for audio-only files only.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub artist: Option<String>,
    /// Album name tag. Populated for audio-only files only.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub album: Option<String>,
    /// Album artist tag (ID3 TPE2 / Vorbis ALBUMARTIST).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub album_artist: Option<String>,
    /// Track number from tags.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub track_no: Option<u32>,
    /// Path to extracted embedded cover art cached on disk.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub embedded_cover_path: Option<String>,
    /// Canonical artist resolved by musicmeta enrichment (tags > MB > YouTube > filename).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub canonical_artist: Option<String>,
    /// Canonical album resolved by musicmeta enrichment.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub canonical_album: Option<String>,
    /// Canonical title resolved by musicmeta enrichment (YouTube noise stripped).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub canonical_title: Option<String>,
    /// Release year from MusicBrainz when a confident match was found.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub year: Option<u32>,
    /// MusicBrainz release MBID when match confidence >= 90.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mb_release_id: Option<String>,
    /// MusicBrainz match score (0-100). Present only when a lookup was attempted and matched.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub match_confidence: Option<u32>,
    /// True when ffmpeg scrubber sprite sheets cover the full video duration.
    #[serde(default)]
    pub scrub_sprites_complete: bool,
    /// Sprite sheet paths under `.ruforge/thumbs/` (read-only at scan time).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub scrub_sprite_paths: Vec<String>,
    /// Channel and online stats from the yt-dlp sidecar, as of download time.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub youtube: Option<YoutubeSourceMeta>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaylistCollection {
    pub title: String,
    pub path: String,
    pub item_count: u32,
    pub combined_duration: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stack_thumbnail_path: Option<String>,
    pub items: Vec<MediaFile>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum GalleryEntry {
    Media {
        #[serde(flatten)]
        file: MediaFile,
    },
    Playlist {
        #[serde(flatten)]
        playlist: PlaylistCollection,
    },
}

/// Strip yt-dlp merge temp (`.temp`) and per-stream (`.f399`) suffixes so sidecars and dedupe match muxed output.
pub(crate) fn strip_ytdlp_stream_suffix(stem: &str) -> &str {
    let stem = strip_ytdlp_temp_suffix(stem);
    let Some(dot_f) = stem.rfind(".f") else {
        return stem;
    };
    let tail = &stem[dot_f + 2..];
    if tail.is_empty() {
        return stem;
    }
    if tail
        .chars()
        .all(|c| c.is_ascii_digit() || c == '-' || c == '.')
    {
        return &stem[..dot_f];
    }
    stem
}

fn strip_ytdlp_temp_suffix(stem: &str) -> &str {
    const TEMP: &str = ".temp";
    if stem.ends_with(TEMP) && stem.len() > TEMP.len() {
        return &stem[..stem.len() - TEMP.len()];
    }
    stem
}

pub(crate) fn is_ytdlp_stream_intermediate_stem(stem: &str) -> bool {
    strip_ytdlp_stream_suffix(stem) != stem
}

fn is_ytdlp_temp_merge_stem(stem: &str) -> bool {
    strip_ytdlp_temp_suffix(stem) != stem
}

fn sibling_final_muxed_video_exists(parent: &std::path::Path, base_stem: &str) -> bool {
    for ext in ["mp4", "mkv", "webm"] {
        let candidate = parent.join(format!("{base_stem}.{ext}"));
        if candidate.is_file() {
            return true;
        }
    }
    false
}

fn should_hard_skip_stranded_ytdlp_temp(path: &std::path::Path) -> bool {
    let stem = match path.file_stem().and_then(|s| s.to_str()) {
        Some(s) => s,
        None => return false,
    };
    if !is_ytdlp_temp_merge_stem(stem) {
        return false;
    }
    let parent = match path.parent() {
        Some(p) => p,
        None => return false,
    };
    let base = strip_ytdlp_stream_suffix(stem);
    sibling_final_muxed_video_exists(parent, base)
}

/// The one filter deciding which files the library walk (and the priority enumeration) picks up.
pub(crate) fn is_walkable_media_file(path: &std::path::Path, ext: &str) -> bool {
    is_media_ext(ext) && !should_hard_skip_stranded_ytdlp_temp(path)
}

pub(crate) fn resolve_info_json_path(parent: &std::path::Path, stem: &str) -> Option<std::path::PathBuf> {
    for candidate in [stem, strip_ytdlp_stream_suffix(stem)] {
        let primary = parent.join(format!("{}.info.json", candidate));
        if primary.is_file() {
            return Some(primary);
        }
        let double_dot = parent.join(format!("{}..info.json", candidate));
        if double_dot.is_file() {
            return Some(double_dot);
        }
    }
    None
}

fn normalize_group_title(raw: &str) -> String {
    raw.trim().to_lowercase()
}

fn media_title_for_grouping(file: &MediaFile, path: &Path) -> String {
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("");
    let base = strip_ytdlp_stream_suffix(stem);
    let name = file.name.trim();
    if !name.is_empty() && !name.eq_ignore_ascii_case(stem) && !name.eq_ignore_ascii_case(base) {
        return normalize_group_title(name);
    }
    normalize_group_title(base)
}

fn leading_index_from_media_stem(stem: &str) -> Option<u32> {
    let trimmed = stem.trim();
    let digits: String = trimmed.chars().take_while(|c| c.is_ascii_digit()).collect();
    if digits.is_empty() {
        return None;
    }
    digits.parse::<u32>().ok().filter(|&n| n > 0)
}

fn compare_media_playlist_order(a: &MediaFile, b: &MediaFile) -> std::cmp::Ordering {
    use std::cmp::Ordering;
    match (a.playlist_index, b.playlist_index) {
        (Some(ia), Some(ib)) => ia.cmp(&ib),
        (Some(_), None) => Ordering::Less,
        (None, Some(_)) => Ordering::Greater,
        (None, None) => {
            let pa = Path::new(&a.path);
            let pb = Path::new(&b.path);
            let sa = pa
                .file_stem()
                .and_then(|s| s.to_str())
                .and_then(leading_index_from_media_stem);
            let sb = pb
                .file_stem()
                .and_then(|s| s.to_str())
                .and_then(leading_index_from_media_stem);
            match (sa, sb) {
                (Some(ia), Some(ib)) => ia.cmp(&ib),
                _ => a.name.to_lowercase().cmp(&b.name.to_lowercase()),
            }
        }
    }
}

pub(crate) fn gallery_skip_subdirectory(folder_name: &str) -> bool {
    folder_name.starts_with('.') || folder_name == THUMB_DIR_NAME
}

/// Stable key for collapsing multiple on-disk outputs of the same YouTube item.
pub(crate) fn media_library_dedupe_key(file: &MediaFile) -> Option<String> {
    if let Some(id) = file
        .source_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        return Some(format!("id:{id}"));
    }
    if let Some(url) = file
        .source_url
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        return Some(format!("url:{url}"));
    }
    None
}

/// Group key for dedupe and orphan cleanup (id/url when known, else same-folder title).
pub(crate) fn media_library_group_key(path: &Path, file: &MediaFile) -> String {
    if let Some(k) = media_library_dedupe_key(file) {
        return k;
    }
    if let (Some(parent), Some(stem)) = (
        path.parent(),
        path.file_stem().and_then(|s| s.to_str()),
    ) {
        if let Some(sidecar) = resolve_info_json_path(parent, stem) {
            let (_, _, _, _, _, source_id, _) = ytdlp_sidecar_metadata(sidecar.as_path());
            if let Some(id) = source_id
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                return format!("id:{id}");
            }
            let (_, _, _, _, source_url, _, _) = ytdlp_sidecar_metadata(sidecar.as_path());
            if let Some(url) = source_url
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                return format!("url:{url}");
            }
        }
    }
    let parent = path
        .parent()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    let title = media_title_for_grouping(file, path);
    format!("stem:{parent}|{title}")
}

/// Higher score wins when two library files share a group key (prefer muxed, not `.fNNN` intermediates).
pub(crate) fn media_library_keep_score(path: &Path, file: &MediaFile) -> u64 {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    let mut score: u64 = 0;
    if matches!(ext.as_str(), "mp4" | "mkv" | "webm") {
        score = score.saturating_add(2_000_000_000);
    } else if is_media_ext(&ext) {
        score = score.saturating_add(500_000_000);
    }
    if file.duration.is_finite() && file.duration > 0.0 {
        score = score.saturating_add((file.duration as u64).min(50_000_000));
    }
    if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
        if is_ytdlp_stream_intermediate_stem(stem) {
            score = score.saturating_sub(1_500_000_000);
        }
    }
    score.saturating_add(file.size.min(1_000_000_000))
}

pub(crate) fn dedupe_media_files(files: Vec<MediaFile>) -> Vec<MediaFile> {
    let mut best_by_key: HashMap<String, MediaFile> = HashMap::new();
    let mut key_order: Vec<String> = Vec::new();

    for file in files {
        let path = Path::new(&file.path);
        let key = media_library_group_key(path, &file);
        let score = media_library_keep_score(path, &file);
        match best_by_key.get(&key) {
            Some(prev) => {
                let prev_score = media_library_keep_score(Path::new(&prev.path), prev);
                if score > prev_score {
                    best_by_key.insert(key, file);
                }
            }
            None => {
                key_order.push(key.clone());
                best_by_key.insert(key, file);
            }
        }
    }

    let mut out = Vec::new();
    for key in key_order {
        if let Some(file) = best_by_key.remove(&key) {
            out.push(file);
        }
    }
    out
}

pub(crate) fn dedupe_gallery_entries(entries: Vec<GalleryEntry>) -> Vec<GalleryEntry> {
    let mut best_idx_by_key: HashMap<String, usize> = HashMap::new();
    let mut remove_indices: HashSet<usize> = HashSet::new();

    for (i, entry) in entries.iter().enumerate() {
        let GalleryEntry::Media { file } = entry else {
            continue;
        };
        let path = Path::new(&file.path);
        let key = media_library_group_key(path, file);
        let score = media_library_keep_score(path, file);
        if let Some(&prev_i) = best_idx_by_key.get(&key) {
            let GalleryEntry::Media { file: prev_file } = &entries[prev_i] else {
                continue;
            };
            let prev_score = media_library_keep_score(Path::new(&prev_file.path), prev_file);
            if score > prev_score {
                remove_indices.insert(prev_i);
                best_idx_by_key.insert(key, i);
            } else {
                remove_indices.insert(i);
            }
        } else {
            best_idx_by_key.insert(key, i);
        }
    }

    entries
        .into_iter()
        .enumerate()
        .filter_map(|(i, entry)| {
            if remove_indices.contains(&i) {
                return None;
            }
            match entry {
                GalleryEntry::Playlist { mut playlist } => {
                    playlist.items = dedupe_media_files(playlist.items);
                    playlist.item_count = playlist.items.len() as u32;
                    Some(GalleryEntry::Playlist { playlist })
                }
                other => Some(other),
            }
        })
        .collect()
}

fn gallery_path_key(path: &str) -> String {
    crate::commands::media::normalize_media_key(path)
}

fn playlist_with_items(mut playlist: PlaylistCollection, items: Vec<MediaFile>) -> PlaylistCollection {
    let combined_duration = items.iter().map(|item| item.duration).sum();
    let stack_ok = playlist.stack_thumbnail_path.as_ref().is_some_and(|thumb| {
        items.iter().any(|item| {
            item.thumbnail_path.as_ref() == Some(thumb)
                || item.ruforge_poster_path.as_ref() == Some(thumb)
        })
    });
    if !stack_ok {
        playlist.stack_thumbnail_path = items
            .first()
            .and_then(|item| item.thumbnail_path.clone().or_else(|| item.ruforge_poster_path.clone()));
    }
    playlist.item_count = items.len() as u32;
    playlist.combined_duration = combined_duration;
    playlist.items = items;
    playlist
}

pub(crate) fn remove_paths_from_gallery_entries(
    entries: &[GalleryEntry],
    keys: &HashSet<String>,
) -> Vec<GalleryEntry> {
    if keys.is_empty() {
        return entries.to_vec();
    }
    entries
        .iter()
        .filter_map(|entry| match entry {
            GalleryEntry::Media { file } => {
                if keys.contains(&gallery_path_key(&file.path)) {
                    None
                } else {
                    Some(entry.clone())
                }
            }
            GalleryEntry::Playlist { playlist } => {
                let items: Vec<MediaFile> = playlist
                    .items
                    .iter()
                    .filter(|item| !keys.contains(&gallery_path_key(&item.path)))
                    .cloned()
                    .collect();
                if items.is_empty() {
                    None
                } else if items.len() == playlist.items.len() {
                    Some(entry.clone())
                } else {
                    Some(GalleryEntry::Playlist {
                        playlist: playlist_with_items(playlist.clone(), items),
                    })
                }
            }
        })
        .collect()
}

pub(crate) fn retain_existing_media_entries(entries: Vec<GalleryEntry>) -> Vec<GalleryEntry> {
    entries
        .into_iter()
        .filter_map(|entry| match entry {
            GalleryEntry::Media { file } => {
                if Path::new(&file.path).is_file() {
                    Some(GalleryEntry::Media { file })
                } else {
                    None
                }
            }
            GalleryEntry::Playlist { mut playlist } => {
                let items: Vec<MediaFile> = std::mem::take(&mut playlist.items)
                    .into_iter()
                    .filter(|item| Path::new(&item.path).is_file())
                    .collect();
                if items.is_empty() {
                    None
                } else {
                    Some(GalleryEntry::Playlist {
                        playlist: playlist_with_items(playlist, items),
                    })
                }
            }
        })
        .collect()
}

#[cfg(test)]
fn media_file_from_path_for_cleanup(path: &Path) -> Option<MediaFile> {
    let metadata = std::fs::metadata(path).ok()?;
    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("");
    let parent = path.parent().unwrap_or(Path::new(""));
    let sidecar = resolve_info_json_path(parent, stem);
    let (
        duration,
        chapters,
        metadata_title,
        download_metadata_hint,
        source_url,
        source_id,
        playlist_index,
    ) = sidecar
        .as_deref()
        .map(ytdlp_sidecar_metadata)
        .unwrap_or((0.0, None, None, None, None, None, None));
    Some(MediaFile {
        name: metadata_title.unwrap_or_else(|| stem.to_string()),
        path: path.to_string_lossy().to_string(),
        size: metadata.len(),
        created: 0,
        duration,
        thumbnail_path: None,
        ruforge_poster_path: None,
        subtitle_path: None,
        chapters,
        download_metadata_hint,
        source_url,
        source_id,
        playlist_index,
        source: None,
        artist: None,
        album: None,
        album_artist: None,
        track_no: None,
        embedded_cover_path: None,
        canonical_artist: None,
        canonical_album: None,
        canonical_title: None,
        year: None,
        mb_release_id: None,
        match_confidence: None,
        scrub_sprites_complete: true,
        scrub_sprite_paths: Vec::new(),
        youtube: None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strip_ytdlp_stream_suffix_removes_format_tail() {
        assert_eq!(
            strip_ytdlp_stream_suffix("My Video.f399"),
            "My Video"
        );
        assert_eq!(strip_ytdlp_stream_suffix("My Video"), "My Video");
    }

    #[test]
    fn strip_ytdlp_stream_suffix_removes_temp_merge_tail() {
        assert_eq!(
            strip_ytdlp_stream_suffix("My Video.temp"),
            "My Video"
        );
    }

    #[test]
    fn hard_skip_stranded_temp_when_final_mp4_exists() {
        let tmp = std::env::temp_dir().join(format!(
            "ruforge_gallery_temp_skip_{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default()
                .as_nanos()
        ));
        let _ = std::fs::create_dir_all(&tmp);
        let final_mp4 = tmp.join("My Video.mp4");
        let temp_mp4 = tmp.join("My Video.temp.mp4");
        let _ = std::fs::write(&final_mp4, b"x");
        let _ = std::fs::write(&temp_mp4, b"y");
        assert!(should_hard_skip_stranded_ytdlp_temp(&temp_mp4));
        assert!(!should_hard_skip_stranded_ytdlp_temp(&final_mp4));
        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn group_key_inherits_id_from_temp_stem_sidecar() {
        let tmp = std::env::temp_dir().join(format!(
            "ruforge_gallery_temp_key_{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default()
                .as_nanos()
        ));
        let _ = std::fs::create_dir_all(&tmp);
        let info = tmp.join("My Video.info.json");
        std::fs::write(
            &info,
            r#"{"id":"abc123","title":"My Video","webpage_url":"https://www.youtube.com/watch?v=abc123"}"#,
        )
        .expect("write info json");
        let temp_path = tmp.join("My Video.temp.mp4");
        let _ = std::fs::write(&temp_path, b"x").expect("write mp4");

        let file = media_file_from_path_for_cleanup(&temp_path).expect("media file");
        assert_eq!(file.source_id.as_deref(), Some("abc123"));
        assert_eq!(
            media_library_group_key(&temp_path, &file),
            "id:abc123"
        );

        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn group_key_falls_back_to_title_when_no_sidecar_id() {
        let path = Path::new(r"C:\dl\My Video.f399.mp4");
        let file = MediaFile {
            name: "My Video".into(),
            path: path.display().to_string(),
            size: 72,
            created: 0,
            duration: 0.0,
            thumbnail_path: None,
            ruforge_poster_path: None,
            subtitle_path: None,
            chapters: None,
            download_metadata_hint: None,
            source_url: None,
            source_id: None,
            playlist_index: None,
            source: None,
            artist: None,
            album: None,
            album_artist: None,
            track_no: None,
            embedded_cover_path: None,
            canonical_artist: None,
            canonical_album: None,
            canonical_title: None,
            year: None,
            mb_release_id: None,
            match_confidence: None,
            scrub_sprites_complete: true,
            scrub_sprite_paths: Vec::new(),
            youtube: None,
        };
        let key = media_library_group_key(path, &file);
        assert!(key.starts_with("stem:"));
        assert!(key.contains("my video"));
    }

    #[test]
    fn keep_score_prefers_muxed_over_intermediate() {
        let parent = Path::new(r"C:\dl");
        let muxed = MediaFile {
            name: "My Video".into(),
            path: parent.join("My Video.mp4").display().to_string(),
            size: 84_000_000,
            created: 0,
            duration: 924.0,
            thumbnail_path: None,
            ruforge_poster_path: None,
            subtitle_path: None,
            chapters: None,
            download_metadata_hint: None,
            source_url: None,
            source_id: Some("abc123".into()),
            playlist_index: None,
            source: None,
            artist: None,
            album: None,
            album_artist: None,
            track_no: None,
            embedded_cover_path: None,
            canonical_artist: None,
            canonical_album: None,
            canonical_title: None,
            year: None,
            mb_release_id: None,
            match_confidence: None,
            scrub_sprites_complete: true,
            scrub_sprite_paths: Vec::new(),
            youtube: None,
        };
        let intermediate = MediaFile {
            name: "My Video".into(),
            path: parent.join("My Video.f399.mp4").display().to_string(),
            size: 72_000_000,
            created: 0,
            duration: 0.0,
            thumbnail_path: None,
            ruforge_poster_path: None,
            subtitle_path: None,
            chapters: None,
            download_metadata_hint: None,
            source_url: None,
            source_id: None,
            playlist_index: None,
            source: None,
            artist: None,
            album: None,
            album_artist: None,
            track_no: None,
            embedded_cover_path: None,
            canonical_artist: None,
            canonical_album: None,
            canonical_title: None,
            year: None,
            mb_release_id: None,
            match_confidence: None,
            scrub_sprites_complete: true,
            scrub_sprite_paths: Vec::new(),
            youtube: None,
        };
        let muxed_path = Path::new(&muxed.path);
        let inter_path = Path::new(&intermediate.path);
        assert!(
            media_library_keep_score(muxed_path, &muxed)
                > media_library_keep_score(inter_path, &intermediate)
        );
        assert_eq!(
            media_library_group_key(muxed_path, &muxed),
            "id:abc123"
        );
        let inter_key = media_library_group_key(inter_path, &intermediate);
        assert!(inter_key.starts_with("stem:"));
    }

    #[test]
    fn group_key_inherits_id_from_muxed_sidecar_stem() {
        let tmp = std::env::temp_dir().join(format!(
            "ruforge_gallery_test_{}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default()
                .as_nanos()
        ));
        let _ = std::fs::create_dir_all(&tmp);
        let info = tmp.join("My Video.info.json");
        std::fs::write(
            &info,
            r#"{"id":"abc123","title":"My Video","webpage_url":"https://www.youtube.com/watch?v=abc123"}"#,
        )
        .expect("write info json");
        let inter_path = tmp.join("My Video.f399.mp4");
        let _ = std::fs::write(&inter_path, b"x").expect("write mp4");

        let file = media_file_from_path_for_cleanup(&inter_path).expect("media file");
        assert_eq!(file.source_id.as_deref(), Some("abc123"));
        assert_eq!(
            media_library_group_key(&inter_path, &file),
            "id:abc123"
        );

        let _ = std::fs::remove_dir_all(&tmp);
    }

    fn test_media(path: &str) -> MediaFile {
        MediaFile {
            name: path.into(),
            path: path.into(),
            size: 1,
            created: 1,
            duration: 10.0,
            thumbnail_path: None,
            ruforge_poster_path: None,
            subtitle_path: None,
            chapters: None,
            download_metadata_hint: None,
            source_url: None,
            source_id: None,
            playlist_index: None,
            source: None,
            artist: None,
            album: None,
            album_artist: None,
            track_no: None,
            embedded_cover_path: None,
            canonical_artist: None,
            canonical_album: None,
            canonical_title: None,
            year: None,
            mb_release_id: None,
            match_confidence: None,
            scrub_sprites_complete: false,
            scrub_sprite_paths: Vec::new(),
            youtube: None,
        }
    }

    #[test]
    fn remove_paths_drops_flat_media_case_insensitively() {
        let entries = vec![
            GalleryEntry::Media {
                file: test_media(r"C:\Videos\A.mp4"),
            },
            GalleryEntry::Media {
                file: test_media(r"C:\Videos\B.mp4"),
            },
        ];
        let mut keys = HashSet::new();
        keys.insert(gallery_path_key(r"c:/videos/a.mp4"));
        let next = remove_paths_from_gallery_entries(&entries, &keys);
        assert_eq!(next.len(), 1);
        match &next[0] {
            GalleryEntry::Media { file } => assert!(file.path.ends_with("B.mp4")),
            _ => panic!("expected media"),
        }
    }

    #[cfg(not(windows))]
    #[test]
    fn remove_paths_keeps_a_linux_file_that_differs_only_in_case() {
        let entries = vec![
            GalleryEntry::Media { file: test_media("/M/song.mp3") },
            GalleryEntry::Media { file: test_media("/M/Song.mp3") },
        ];
        let keys = HashSet::from([gallery_path_key("/M/song.mp3")]);
        let next = remove_paths_from_gallery_entries(&entries, &keys);
        assert_eq!(next.len(), 1);
        match &next[0] {
            GalleryEntry::Media { file } => assert_eq!(file.path, "/M/Song.mp3"),
            _ => panic!("expected media"),
        }
    }

    #[test]
    fn remove_paths_drops_empty_playlist() {
        let entries = vec![GalleryEntry::Playlist {
            playlist: PlaylistCollection {
                title: "P".into(),
                path: "P".into(),
                item_count: 1,
                combined_duration: 10.0,
                stack_thumbnail_path: None,
                items: vec![test_media("a.mp3")],
            },
        }];
        let mut keys = HashSet::new();
        keys.insert(gallery_path_key("a.mp3"));
        let next = remove_paths_from_gallery_entries(&entries, &keys);
        assert!(next.is_empty());
    }

    #[test]
    fn retain_existing_drops_missing_files() {
        let dir = tempfile::tempdir().unwrap();
        let alive = dir.path().join("alive.mp4");
        std::fs::write(&alive, b"x").unwrap();
        let entries = vec![
            GalleryEntry::Media {
                file: test_media(&alive.to_string_lossy()),
            },
            GalleryEntry::Media {
                file: test_media(&dir.path().join("gone.mp4").to_string_lossy()),
            },
        ];
        let next = retain_existing_media_entries(entries);
        assert_eq!(next.len(), 1);
        match &next[0] {
            GalleryEntry::Media { file } => assert_eq!(Path::new(&file.path), alive.as_path()),
            _ => panic!("expected media"),
        }
    }
}
