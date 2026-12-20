use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::utils::{is_audio_only_ext, resolve_info_json_path, THUMB_DIR_NAME};

mod artist;
mod backfill;
mod title;

pub use artist::{
    ensure_artist_meta_sidecar, get_artist_info, read_artist_meta_sidecar, ArtistInfoDto,
    ArtistMetaSidecarDto,
};
pub(crate) use artist::{load_or_fetch_artist_meta, normalize_artist_sidecar_stem};
pub use backfill::{backfill_music_meta, ensure_music_meta, find_recent_audio_files, read_music_meta};
pub use title::{clean_music_title, normalize_identity_token};

use artist::load_or_fetch_artist_meta_in;
use title::{artist_from_stem, drop_single_track_pseudo_album, title_from_stem};

const MB_API_BASE: &str = "https://musicbrainz.org/ws/2";
const MB_SCORE_FLOOR: u32 = 90;
const SIDECAR_SCHEMA_VERSION: u32 = 2;
const RATE_LIMIT_MS: u64 = 1100;

static MB_RATE_GATE: OnceLock<tokio::sync::Mutex<Instant>> = OnceLock::new();

fn mb_rate_gate() -> &'static tokio::sync::Mutex<Instant> {
    MB_RATE_GATE.get_or_init(|| {
        tokio::sync::Mutex::new(Instant::now() - Duration::from_secs(2))
    })
}

pub fn user_agent() -> String {
    format!(
        "RuForge/{} ( https://ruforge.app )",
        env!("CARGO_PKG_VERSION")
    )
}

// ---- Sidecar types -------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MusicMetaYoutubeDto {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub view_count: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub like_count: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub upload_date: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MusicMetaSidecarDto {
    pub schema_version: u32,
    pub enriched_at: String,
    pub identity_source: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub canonical_artist: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub canonical_album: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub canonical_title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub year: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mb_recording_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mb_release_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mb_release_group_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub match_confidence: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub youtube: Option<MusicMetaYoutubeDto>,
    #[serde(default)]
    pub genres: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub artist_mb_id: Option<String>,
}

#[derive(Debug, Clone, Copy)]
pub enum EnrichMode {
    Full { force: bool },
    ArtistTagsOnly,
}

#[derive(Debug, Clone, Copy)]
pub struct EnrichOpts {
    pub artist_tags: bool,
}

impl Default for EnrichOpts {
    fn default() -> Self {
        Self { artist_tags: true }
    }
}

pub fn sidecar_needs_artist_tags(dto: &MusicMetaSidecarDto) -> bool {
    dto.genres.is_empty() && dto.artist_mb_id.is_none()
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MusicMetaBackfillProgress {
    pub done: u32,
    pub total: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub current_title: Option<String>,
}

// ---- Internal helpers ----------------------------------------------------

struct TagMeta {
    artist: Option<String>,
    album: Option<String>,
    title: Option<String>,
    has_embedded_cover: bool,
}

struct YtMeta {
    title: Option<String>,
    artist: Option<String>,
    album: Option<String>,
    snapshot: MusicMetaYoutubeDto,
}

struct MbResult {
    recording_id: String,
    release_id: String,
    release_group_id: Option<String>,
    artist: Option<String>,
    album: Option<String>,
    title: Option<String>,
    year: Option<u32>,
    score: u32,
}

pub(crate) fn iso_now() -> String {
    chrono::Utc::now().to_rfc3339()
}

pub fn sidecar_path_for(parent: &Path, stem: &str) -> PathBuf {
    parent.join(format!("{stem}.musicmeta.json"))
}

pub fn read_sidecar(path: &Path) -> Option<MusicMetaSidecarDto> {
    let content = std::fs::read_to_string(path).ok()?;
    serde_json::from_str(&content).ok()
}

fn write_sidecar(path: &Path, dto: &MusicMetaSidecarDto) -> bool {
    let Ok(json) = serde_json::to_string_pretty(dto) else {
        return false;
    };
    std::fs::write(path, json).is_ok()
}

pub(crate) fn read_json_sidecar<T: serde::de::DeserializeOwned>(path: &Path) -> Option<T> {
    let content = std::fs::read_to_string(path).ok()?;
    serde_json::from_str(&content).ok()
}

pub(crate) fn write_json_sidecar<T: Serialize>(path: &Path, dto: &T) -> bool {
    let Ok(json) = serde_json::to_string_pretty(dto) else {
        return false;
    };
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    std::fs::write(path, json).is_ok()
}

// ---- Tag reading ---------------------------------------------------------

fn read_tags(file_path: &Path) -> TagMeta {
    use lofty::prelude::*;
    use lofty::probe::Probe;

    let mut artist = None;
    let mut album = None;
    let mut title = None;
    let mut has_embedded_cover = false;

    if let Ok(tagged) = Probe::open(file_path).and_then(|p| p.read()) {
        if let Some(tag) = tagged.primary_tag().or_else(|| tagged.first_tag()) {
            use lofty::tag::Accessor;
            if let Some(v) = tag.artist().map(|s| s.to_string()).filter(|s| !s.is_empty()) {
                artist = Some(v);
            }
            if let Some(v) = tag.album().map(|s| s.to_string()).filter(|s| !s.is_empty()) {
                album = Some(v);
            }
            if let Some(v) = tag.title().map(|s| s.to_string()).filter(|s| !s.is_empty()) {
                title = Some(v);
            }
            has_embedded_cover = tag.pictures().first().is_some();
        }
    }

    TagMeta { artist, album, title, has_embedded_cover }
}

// ---- .info.json reading --------------------------------------------------

fn read_yt_meta(info_json: Option<&serde_json::Value>) -> YtMeta {
    let empty_snapshot = MusicMetaYoutubeDto {
        view_count: None,
        like_count: None,
        upload_date: None,
        description: None,
        source_url: None,
        source_id: None,
    };

    let Some(j) = info_json else {
        return YtMeta { title: None, artist: None, album: None, snapshot: empty_snapshot };
    };

    let title = j["title"]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| clean_music_title(s));

    let artist = j["artist"]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from)
        .or_else(|| j["uploader"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from))
        .or_else(|| j["creator"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from));

    let album = j["album"]
        .as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from);

    let snapshot = MusicMetaYoutubeDto {
        view_count: j["view_count"].as_u64()
            .or_else(|| j["view_count"].as_i64().map(|v| v.max(0) as u64)),
        like_count: j["like_count"].as_u64()
            .or_else(|| j["like_count"].as_i64().map(|v| v.max(0) as u64)),
        upload_date: j["upload_date"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from),
        description: j["description"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from),
        source_url: j["webpage_url"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from),
        source_id: j["id"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from),
    };

    YtMeta { title, artist, album, snapshot }
}

// ---- Cover existence check -----------------------------------------------

fn local_cover_exists(parent: &Path, stem: &str, has_embedded_cover: bool) -> bool {
    if has_embedded_cover {
        return true;
    }
    // Lofty already extracted to this path if there was embedded art
    if parent.join(THUMB_DIR_NAME).join(stem).join("music_cover.jpg").is_file() {
        return true;
    }
    // yt-dlp thumbnail sidecar
    parent.join(format!("{stem}.jpg")).is_file() || parent.join(format!("{stem}.webp")).is_file()
}

// ---- Rate gate -----------------------------------------------------------

pub(crate) async fn rate_gate_wait() {
    let gate = mb_rate_gate();
    let mut last = gate.lock().await;
    let elapsed = last.elapsed();
    if elapsed < Duration::from_millis(RATE_LIMIT_MS) {
        tokio::time::sleep(Duration::from_millis(RATE_LIMIT_MS) - elapsed).await;
    }
    *last = Instant::now();
}

pub fn build_http_client() -> Option<reqwest::Client> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .user_agent(user_agent())
        .build()
        .ok()
}

// ---- MusicBrainz lookup --------------------------------------------------

fn parse_year(date_str: &str) -> Option<u32> {
    let digits: String = date_str.chars().take(4).filter(|c| c.is_ascii_digit()).collect();
    if digits.len() == 4 { digits.parse().ok() } else { None }
}

async fn search_mb_recording(title: &str, artist: &str) -> Option<MbResult> {
    let client = build_http_client()?;
    let query = format!(r#"recording:"{title}" AND artist:"{artist}""#);

    rate_gate_wait().await;

    let resp = client
        .get(format!("{MB_API_BASE}/recording"))
        .query(&[("query", query.as_str()), ("fmt", "json")])
        .send()
        .await
        .ok()?;

    if !resp.status().is_success() {
        return None;
    }

    let json: serde_json::Value = resp.json().await.ok()?;
    let rec = json["recordings"].as_array()?.first()?;

    let score = rec["score"].as_u64().unwrap_or(0) as u32;
    if score < MB_SCORE_FLOOR {
        return None;
    }

    let recording_id = rec["id"].as_str()?.to_string();
    let mb_title = rec["title"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from);

    let mb_artist = rec["artist-credit"]
        .as_array()
        .and_then(|credits| credits.first())
        .and_then(|c| c["name"].as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from);

    let release = rec["releases"].as_array()?.first()?;
    let release_id = release["id"].as_str()?.to_string();
    let release_group_id = release["release-group"]["id"].as_str().map(String::from);
    let mb_album = release["title"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from);
    let year = release["date"].as_str().and_then(parse_year);

    Some(MbResult {
        recording_id,
        release_id,
        release_group_id,
        artist: mb_artist,
        album: mb_album,
        title: mb_title,
        year,
        score,
    })
}

// ---- Cover Art Archive fetch ---------------------------------------------

async fn fetch_caa_cover(release_id: &str) -> Option<Vec<u8>> {
    let client = build_http_client()?;

    rate_gate_wait().await;

    let resp = client
        .get(format!("https://coverartarchive.org/release/{release_id}/front-500"))
        .send()
        .await
        .ok()?;

    if !resp.status().is_success() {
        return None;
    }

    resp.bytes().await.ok().map(|b| b.to_vec())
}

// ---- Identity resolution -------------------------------------------------

/// Returns (value, from_tags, from_mb, from_yt) for one field.
fn album_folder_fallback(media: &Path) -> Option<String> {
    let track_dir = media.parent()?;
    let album_dir = track_dir.parent()?;
    let raw = album_dir.file_name()?.to_str()?.trim();
    if raw.is_empty() {
        return None;
    }
    match raw {
        "Playlists" | "Music" | "Videos" | THUMB_DIR_NAME => None,
        s => {
            let name = s.strip_prefix("Album - ").unwrap_or(s).trim();
            if name.is_empty() {
                None
            } else {
                Some(name.to_string())
            }
        }
    }
}

fn resolve_canonical_album(
    yt: Option<String>,
    tag: Option<String>,
    mb: Option<String>,
    folder: Option<String>,
) -> (Option<String>, bool, bool, bool) {
    if let Some(v) = yt.filter(|s| !s.trim().is_empty()) {
        return (Some(v), false, false, true);
    }
    if let Some(v) = tag.filter(|s| !s.trim().is_empty()) {
        return (Some(v), true, false, false);
    }
    if let Some(v) = mb.filter(|s| !s.trim().is_empty()) {
        return (Some(v), false, true, false);
    }
    (folder.filter(|s| !s.trim().is_empty()), false, false, false)
}

fn resolve_field(
    tag: Option<String>,
    mb: Option<String>,
    yt: Option<String>,
    fallback: Option<String>,
) -> (Option<String>, bool, bool, bool) {
    if let Some(v) = tag.filter(|s| !s.is_empty()) {
        return (Some(v), true, false, false);
    }
    if let Some(v) = mb.filter(|s| !s.is_empty()) {
        return (Some(v), false, true, false);
    }
    if let Some(v) = yt.filter(|s| !s.is_empty()) {
        return (Some(v), false, false, true);
    }
    (fallback.filter(|s| !s.is_empty()), false, false, false)
}

fn identity_source(from_tag: bool, from_mb: bool, from_yt: bool) -> &'static str {
    if from_tag { "tags" }
    else if from_mb { "musicbrainz" }
    else if from_yt { "youtube" }
    else { "filename" }
}

// ---- Core enrichment logic -----------------------------------------------

async fn apply_artist_tags_to_dto(
    app_data_root: &Path,
    dto: &mut MusicMetaSidecarDto,
    artist_name: Option<&str>,
    artist_tags: bool,
) {
    if !artist_tags {
        dto.genres.clear();
        dto.artist_mb_id = None;
        return;
    }
    let Some(name) = artist_name.filter(|s| !s.trim().is_empty()) else {
        dto.genres.clear();
        dto.artist_mb_id = None;
        return;
    };
    if let Some(meta) = load_or_fetch_artist_meta_in(app_data_root, name, false).await {
        dto.genres = meta.genres;
        dto.artist_mb_id = Some(meta.mb_id);
    } else {
        dto.genres.clear();
        dto.artist_mb_id = None;
    }
}

/// Enrich a single audio file. Returns true if a sidecar was written (new or updated).
pub async fn enrich_music_meta_path(
    app: &AppHandle,
    media: &Path,
    mode: EnrichMode,
    opts: EnrichOpts,
) -> bool {
    let Ok(app_data) = app.path().app_data_dir() else {
        return false;
    };
    enrich_music_meta_at(&app_data, media, mode, opts).await
}

pub async fn enrich_music_meta_at(
    app_data_root: &Path,
    media: &Path,
    mode: EnrichMode,
    opts: EnrichOpts,
) -> bool {
    let ext = media.extension().and_then(|s| s.to_str()).unwrap_or("").to_ascii_lowercase();
    if !is_audio_only_ext(&ext) {
        return false;
    }

    let Some(parent) = media.parent() else { return false; };
    let Some(stem) = media.file_stem().and_then(|s| s.to_str()) else { return false; };
    let sidecar = sidecar_path_for(parent, stem);

    if matches!(mode, EnrichMode::ArtistTagsOnly) {
        let Some(mut dto) = read_sidecar(&sidecar) else {
            return false;
        };
        if !sidecar_needs_artist_tags(&dto) {
            return false;
        }
        let artist = dto
            .canonical_artist
            .clone()
            .and_then(|s| {
                let t = s.trim().to_string();
                if t.is_empty() { None } else { Some(t) }
            });
        apply_artist_tags_to_dto(app_data_root, &mut dto, artist.as_deref(), true).await;
        if !sidecar_needs_artist_tags(&dto) {
            dto.schema_version = SIDECAR_SCHEMA_VERSION;
            dto.enriched_at = iso_now();
            return write_sidecar(&sidecar, &dto);
        }
        return false;
    }

    let EnrichMode::Full { force } = mode else {
        return false;
    };

    if !force && sidecar.is_file() {
        return false;
    }

    let info_path = resolve_info_json_path(parent, stem);
    let info_json = info_path
        .as_ref()
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok());

    let tags = read_tags(media);
    let yt = read_yt_meta(info_json.as_ref());

    let mb_match = {
        let lookup_title = tags.title.clone()
            .or_else(|| yt.title.clone())
            .unwrap_or_else(|| title_from_stem(stem));
        let lookup_artist = tags.artist.clone()
            .or_else(|| yt.artist.clone())
            .or_else(|| artist_from_stem(stem));

        if lookup_title.is_empty() {
            None
        } else if let Some(artist) = lookup_artist {
            search_mb_recording(&lookup_title, &artist).await
        } else {
            None
        }
    };

    let (canonical_title, t_tag, t_mb, t_yt) = resolve_field(
        tags.title.clone(),
        mb_match.as_ref().and_then(|m| m.title.clone()),
        yt.title.clone(),
        Some(title_from_stem(stem)),
    );
    let (canonical_artist, a_tag, a_mb, a_yt) = resolve_field(
        tags.artist.clone(),
        mb_match.as_ref().and_then(|m| m.artist.clone()),
        yt.artist.clone(),
        artist_from_stem(stem),
    );
    let (canonical_album, al_tag, al_mb, al_yt) = resolve_canonical_album(
        yt.album.clone(),
        tags.album.clone(),
        mb_match.as_ref().and_then(|m| m.album.clone()),
        album_folder_fallback(media),
    );
    let canonical_album = drop_single_track_pseudo_album(canonical_album, &canonical_title);

    let src = identity_source(
        t_tag || a_tag || al_tag,
        t_mb || a_mb || al_mb,
        t_yt || a_yt || al_yt,
    );

    if !local_cover_exists(parent, stem, tags.has_embedded_cover) {
        if let Some(release_id) = mb_match.as_ref().map(|m| m.release_id.clone()) {
            if let Some(bytes) = fetch_caa_cover(&release_id).await {
                let cover_path = parent.join(THUMB_DIR_NAME).join(stem).join("music_cover.jpg");
                if let Some(cover_parent) = cover_path.parent() {
                    let _ = std::fs::create_dir_all(cover_parent);
                }
                let _ = std::fs::write(&cover_path, bytes);
            }
        }
    }

    let mut dto = MusicMetaSidecarDto {
        schema_version: SIDECAR_SCHEMA_VERSION,
        enriched_at: iso_now(),
        identity_source: src.to_string(),
        canonical_artist: canonical_artist.clone(),
        canonical_album,
        canonical_title,
        year: mb_match.as_ref().and_then(|m| m.year),
        mb_recording_id: mb_match.as_ref().map(|m| m.recording_id.clone()),
        mb_release_id: mb_match.as_ref().map(|m| m.release_id.clone()),
        mb_release_group_id: mb_match.as_ref().and_then(|m| m.release_group_id.clone()),
        match_confidence: mb_match.as_ref().map(|m| m.score),
        youtube: Some(yt.snapshot),
        genres: Vec::new(),
        artist_mb_id: None,
    };

    apply_artist_tags_to_dto(
        app_data_root,
        &mut dto,
        canonical_artist.as_deref(),
        opts.artist_tags,
    )
    .await;

    write_sidecar(&sidecar, &dto)
}

// ---- Tests ---------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::{clean_music_title, read_sidecar, sidecar_needs_artist_tags};

    macro_rules! clean_eq {
        ($input:expr, $expected:expr) => {
            assert_eq!(
                clean_music_title($input),
                $expected,
                "input: {:?}",
                $input
            );
        };
    }

    #[test]
    fn strips_official_video_paren() {
        clean_eq!("Lucid Dreams (Official Video)", "Lucid Dreams");
    }

    #[test]
    fn strips_official_music_video() {
        clean_eq!("Rockstar (Official Music Video)", "Rockstar");
    }

    #[test]
    fn strips_hd_bracket() {
        clean_eq!("Circles [HD]", "Circles");
    }

    #[test]
    fn strips_lyrics_paren() {
        clean_eq!("Sunflower (Lyrics)", "Sunflower");
    }

    #[test]
    fn strips_stacked_noise() {
        clean_eq!("Track Name (Official Video) [HD]", "Track Name");
    }

    #[test]
    fn strips_prod_suffix() {
        clean_eq!("Beat prod. Some Producer", "Beat");
    }

    #[test]
    fn strips_pipe_genre_tail() {
        clean_eq!(
            "Cartoon, Jéja - On & On (feat. Daniel Levi) | Electronic Pop | NCS - Copyright Free Music",
            "Cartoon, Jéja - On & On (feat. Daniel Levi)"
        );
        clean_eq!(
            "On & On (feat. Daniel Levi) \u{FF5C} Electronic Pop \u{FF5C} NCS - Copyright Free Music",
            "On & On (feat. Daniel Levi)"
        );
        clean_eq!("Disfigure - Blank [NCS Release]", "Disfigure - Blank");
    }

    #[test]
    fn preserves_core_title() {
        clean_eq!("  Blinding Lights  ", "Blinding Lights");
    }

    #[test]
    fn empty_input() {
        clean_eq!("", "");
    }

    #[test]
    fn title_without_noise_unchanged() {
        clean_eq!("Bohemian Rhapsody", "Bohemian Rhapsody");
    }

    #[test]
    fn strips_4k_bracket() {
        clean_eq!("Song [4K]", "Song");
    }

    #[test]
    fn strips_audio_paren() {
        clean_eq!("Track (Audio)", "Track");
    }

    #[test]
    fn v1_sidecar_deserializes_with_empty_artist_tag_fields() {
        let json = r#"{
            "schemaVersion": 1,
            "enrichedAt": "2024-01-01T00:00:00Z",
            "identitySource": "youtube",
            "canonicalArtist": "Artist",
            "canonicalTitle": "Song"
        }"#;
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("track.musicmeta.json");
        std::fs::write(&path, json).unwrap();
        let dto = read_sidecar(&path).expect("parse v1 sidecar");
        assert_eq!(dto.schema_version, 1);
        assert!(dto.genres.is_empty());
        assert!(dto.artist_mb_id.is_none());
        assert!(sidecar_needs_artist_tags(&dto));
    }

    #[tokio::test]
    async fn apply_artist_tags_reads_cached_artist_sidecar_without_refetch() {
        use super::artist::{artist_meta_sidecar_from_info, artist_meta_sidecar_path_in};
        use super::{
            apply_artist_tags_to_dto, write_json_sidecar, ArtistInfoDto, MusicMetaSidecarDto,
            SIDECAR_SCHEMA_VERSION,
        };

        let tmp = tempfile::tempdir().unwrap();
        let app_data = tmp.path();
        let artist_info = ArtistInfoDto {
            mb_id: "cached-mbid".to_string(),
            name: "Rick Astley".to_string(),
            artist_type: Some("Person".to_string()),
            disambiguation: None,
            origin_city: None,
            country: None,
            genres: vec!["pop".to_string(), "dance-pop".to_string()],
        };
        let artist_path = artist_meta_sidecar_path_in(app_data, "Rick Astley");
        write_json_sidecar(&artist_path, &artist_meta_sidecar_from_info(artist_info));

        let mut dto = MusicMetaSidecarDto {
            schema_version: SIDECAR_SCHEMA_VERSION,
            enriched_at: "2024-01-01T00:00:00Z".to_string(),
            identity_source: "youtube".to_string(),
            canonical_artist: Some("Rick Astley".to_string()),
            canonical_album: None,
            canonical_title: Some("Never Gonna Give You Up".to_string()),
            year: None,
            mb_recording_id: None,
            mb_release_id: None,
            mb_release_group_id: None,
            match_confidence: None,
            youtube: None,
            genres: Vec::new(),
            artist_mb_id: None,
        };

        apply_artist_tags_to_dto(app_data, &mut dto, Some("Rick Astley"), true).await;
        assert_eq!(dto.genres, vec!["pop", "dance-pop"]);
        assert_eq!(dto.artist_mb_id.as_deref(), Some("cached-mbid"));
    }
}
