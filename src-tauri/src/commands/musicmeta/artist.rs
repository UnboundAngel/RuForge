use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use super::{
    build_http_client, iso_now, rate_gate_wait, read_json_sidecar, write_json_sidecar, MB_API_BASE,
};

const ARTIST_META_SCHEMA_VERSION: u32 = 1;

// ---- Artist info (ephemeral, display-only) --------------------------------

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtistInfoDto {
    pub mb_id: String,
    pub name: String,
    /// e.g. "Person" / "Group" / "Orchestra"
    pub artist_type: Option<String>,
    /// Short disambiguation from MB, e.g. "American rapper"
    pub disambiguation: Option<String>,
    /// begin-area name, e.g. "Chicago"
    pub origin_city: Option<String>,
    /// Two-letter country code, e.g. "US"
    pub country: Option<String>,
    /// Up to 5 top genre/tag names
    pub genres: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtistMetaSidecarDto {
    pub schema_version: u32,
    pub fetched_at: String,
    pub mb_id: String,
    pub name: String,
    pub artist_type: Option<String>,
    pub disambiguation: Option<String>,
    pub origin_city: Option<String>,
    pub country: Option<String>,
    pub genres: Vec<String>,
}

pub(crate) fn normalize_artist_sidecar_stem(artist_name: &str) -> String {
    let mut out = String::with_capacity(artist_name.len());
    let mut prev_sep = false;
    for ch in artist_name.trim().to_lowercase().chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch);
            prev_sep = false;
        } else if !prev_sep {
            out.push('_');
            prev_sep = true;
        }
    }
    let stem = out.trim_matches('_');
    if stem.is_empty() {
        "unknown_artist".to_string()
    } else {
        stem.to_string()
    }
}

pub(super) fn artist_meta_sidecar_path_in(app_data_root: &Path, artist_name: &str) -> PathBuf {
    let stem = normalize_artist_sidecar_stem(artist_name);
    app_data_root
        .join("musicmeta")
        .join("artists")
        .join(format!("{stem}.artistmeta.json"))
}

fn artist_meta_sidecar_path(app: &AppHandle, artist_name: &str) -> Option<PathBuf> {
    let root = app.path().app_data_dir().ok()?;
    Some(artist_meta_sidecar_path_in(&root, artist_name))
}

pub(super) async fn load_or_fetch_artist_meta_in(
    app_data_root: &Path,
    artist_name: &str,
    force: bool,
) -> Option<ArtistMetaSidecarDto> {
    let path = artist_meta_sidecar_path_in(app_data_root, artist_name);
    if !force && path.is_file() {
        return read_json_sidecar(&path);
    }
    let info = fetch_artist_info_from_mb(artist_name).await?;
    let dto = artist_meta_sidecar_from_info(info);
    let _ = write_json_sidecar(&path, &dto);
    Some(dto)
}

pub(crate) async fn load_or_fetch_artist_meta(
    app: &AppHandle,
    artist_name: &str,
    force: bool,
) -> Option<ArtistMetaSidecarDto> {
    let root = app.path().app_data_dir().ok()?;
    load_or_fetch_artist_meta_in(&root, artist_name, force).await
}

async fn fetch_artist_info_from_mb(artist_name: &str) -> Option<ArtistInfoDto> {
    if artist_name.trim().is_empty() {
        return None;
    }

    let client = build_http_client()?;
    let query = format!(r#"artist:"{}""#, artist_name.trim());

    rate_gate_wait().await;

    let resp = client
        .get(format!("{MB_API_BASE}/artist"))
        .query(&[("query", query.as_str()), ("fmt", "json"), ("limit", "3")])
        .send()
        .await
        .ok()?;

    if !resp.status().is_success() {
        return None;
    }

    let json: serde_json::Value = resp.json().await.ok()?;
    let artists = json["artists"].as_array()?;

    // Prefer an exact case-insensitive name match; fall back to first result.
    let query_lower = artist_name.trim().to_lowercase();
    let artist = artists
        .iter()
        .find(|a| a["name"].as_str().map(|n| n.to_lowercase() == query_lower).unwrap_or(false))
        .or_else(|| artists.first())?;

    let mb_id = artist["id"].as_str()?.to_string();
    let name = artist["name"].as_str().unwrap_or(artist_name.trim()).to_string();
    let artist_type = artist["type"].as_str().map(String::from);
    let disambiguation = artist["disambiguation"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from);
    let origin_city = artist["begin-area"]["name"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from);
    let country = artist["country"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from);

    let genres: Vec<String> = artist["tags"]
        .as_array()
        .map(|tags| {
            let mut sorted: Vec<(i64, String)> = tags
                .iter()
                .filter_map(|t| {
                    let name = t["name"].as_str()?.to_string();
                    let count = t["count"].as_i64().unwrap_or(0);
                    Some((count, name))
                })
                .collect();
            sorted.sort_by(|a, b| b.0.cmp(&a.0));
            sorted.into_iter().take(5).map(|(_, n)| n).collect()
        })
        .unwrap_or_default();

    Some(ArtistInfoDto { mb_id, name, artist_type, disambiguation, origin_city, country, genres })
}

pub(super) fn artist_meta_sidecar_from_info(info: ArtistInfoDto) -> ArtistMetaSidecarDto {
    ArtistMetaSidecarDto {
        schema_version: ARTIST_META_SCHEMA_VERSION,
        fetched_at: iso_now(),
        mb_id: info.mb_id,
        name: info.name,
        artist_type: info.artist_type,
        disambiguation: info.disambiguation,
        origin_city: info.origin_city,
        country: info.country,
        genres: info.genres,
    }
}

/// Fetch artist metadata from MusicBrainz by display name.
/// Uses the shared rate gate. Returns None when no match is found.
#[tauri::command]
pub async fn get_artist_info(artist_name: String) -> Option<ArtistInfoDto> {
    fetch_artist_info_from_mb(&artist_name).await
}

/// Read artist metadata sidecar by artist display name.
#[tauri::command]
pub async fn read_artist_meta_sidecar(
    app: AppHandle,
    artist_name: String,
) -> Option<ArtistMetaSidecarDto> {
    let path = artist_meta_sidecar_path(&app, &artist_name)?;
    read_json_sidecar(&path)
}

/// Ensure artist metadata sidecar exists; fetches once and writes if missing.
#[tauri::command]
pub async fn ensure_artist_meta_sidecar(
    app: AppHandle,
    artist_name: String,
    force: Option<bool>,
) -> bool {
    let force = force.unwrap_or(false);
    let Some(path) = artist_meta_sidecar_path(&app, &artist_name) else {
        return false;
    };
    if !force && path.is_file() {
        return false;
    }
    load_or_fetch_artist_meta(&app, &artist_name, force)
        .await
        .is_some()
}
