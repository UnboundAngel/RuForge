use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use super::{resolve_info_json_path, strip_ytdlp_stream_suffix};
use crate::library::path_access::allow_library_path;
use crate::library::sidecar_parse::ytdlp_sidecar_metadata;
use crate::utils::{is_media_ext, move_dir, move_file, vtt_sidecars_for_stem, THUMB_DIR_NAME};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RegroupPlaylistItem {
    pub index: u32,
    pub source_id: Option<String>,
    pub title: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RegroupPlaylistResult {
    pub moved: u32,
    pub skipped: u32,
    pub not_found: u32,
    /// Items whose media file could not be moved; they stay where they were.
    pub failed: u32,
    /// One line per failed item or sidecar, capped at [`MAX_ERRORS`].
    pub errors: Vec<String>,
    pub folder_path: String,
}

const MAX_ERRORS: usize = 20;

fn sanitize_playlist_folder_name_regroup(raw: &str) -> String {
    crate::path_guard::sanitize_folder_name(raw, 120, "playlist")
}

fn sidecar_video_id_matches(sidecar_path: Option<&std::path::Path>, source_id: &str) -> bool {
    let Some(path) = sidecar_path else {
        return false;
    };
    let (_, _, _, _, source_url, sid, _) = ytdlp_sidecar_metadata(path);
    if sid.as_deref() == Some(source_id) {
        return true;
    }
    if let Some(url) = source_url.as_deref() {
        if let Some(id) = url
            .split("v=")
            .nth(1)
            .and_then(|rest| rest.split('&').next())
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            if id == source_id {
                return true;
            }
        }
    }
    false
}

fn find_root_media_by_source_id(root: &Path, source_id: &str) -> Option<PathBuf> {
    let Ok(rd) = std::fs::read_dir(root) else {
        return None;
    };
    for ent in rd.flatten() {
        let p = ent.path();
        if !p.is_file() {
            continue;
        }
        let ext = p.extension().and_then(|e| e.to_str()).unwrap_or("");
        if !is_media_ext(ext) {
            continue;
        }
        let stem = p.file_stem().and_then(|s| s.to_str()).unwrap_or("");
        let parent = p.parent().unwrap_or(root);
        let sidecar = resolve_info_json_path(parent, stem);
        if sidecar_video_id_matches(sidecar.as_deref(), source_id) {
            return Some(p);
        }
    }
    None
}

fn file_name_of(p: &Path) -> String {
    p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default()
}

/// Moves the media file, then its sidecars. A sidecar that cannot move leaves the media moved and
/// comes back as a warning; only a failed media move is an error.
fn move_media_bundle(from_media: &Path, dest_media: &Path) -> Result<Vec<String>, String> {
    if dest_media.exists() {
        return Err(format!("{} already exists", file_name_of(dest_media)));
    }
    let parent = from_media.parent().unwrap_or(Path::new("."));
    let src_stem = from_media.file_stem().and_then(|s| s.to_str()).unwrap_or("");
    let dest_parent = dest_media.parent().unwrap_or(Path::new("."));
    let dest_stem = dest_media.file_stem().and_then(|s| s.to_str()).unwrap_or("file");

    move_file(from_media, dest_media).map_err(|e| format!("{}: {e}", file_name_of(from_media)))?;
    let mut warnings = Vec::new();
    let mut try_move = |res: Result<(), String>, what: &Path| {
        if let Err(e) = res {
            warnings.push(format!("{}: {e}", file_name_of(what)));
        }
    };

    // Move flat sidecars: all known extensions across both stem variants.
    for candidate in [src_stem, strip_ytdlp_stream_suffix(src_stem)] {
        for ext in [
            "info.json",
            "..info.json",
            "jpg",
            "webp",
            "sponsorblock.json",
            "musicmeta.json",
            "lyrics.json",
            "comments.json",
        ] {
            let name = if ext == "..info.json" {
                format!("{}..info.json", candidate)
            } else {
                format!("{}.{ext}", candidate)
            };
            let side = parent.join(&name);
            if side.is_file() {
                let dest_name = if ext == "..info.json" {
                    format!("{}..info.json", dest_stem)
                } else {
                    format!("{}.{ext}", dest_stem)
                };
                let dest_side = dest_parent.join(dest_name);
                if !dest_side.exists() {
                    try_move(move_file(&side, &dest_side), &side);
                }
            }
        }

        // Move all VTT sidecars (all language variants).
        if let Ok(vtts) = vtt_sidecars_for_stem(parent, candidate) {
            for (vtt_path, lang) in vtts {
                let dest_vtt_name = if lang == "und" {
                    format!("{dest_stem}.vtt")
                } else {
                    format!("{dest_stem}.{lang}.vtt")
                };
                let dest_vtt = dest_parent.join(dest_vtt_name);
                if !dest_vtt.exists() {
                    try_move(move_file(&vtt_path, &dest_vtt), &vtt_path);
                }
            }
        }

        // Move .ruforge_thumbs/{stem}/ directory.
        let thumb_dir = parent.join(THUMB_DIR_NAME).join(candidate);
        if thumb_dir.is_dir() {
            let dest_thumb = dest_parent.join(THUMB_DIR_NAME).join(dest_stem);
            let _ = std::fs::create_dir_all(dest_thumb.parent().unwrap_or(Path::new(".")));
            if !dest_thumb.exists() {
                try_move(move_dir(&thumb_dir, &dest_thumb), &thumb_dir);
            }
        }
    }
    Ok(warnings)
}

#[tauri::command]
pub fn regroup_playlist_downloads(
    app: tauri::AppHandle,
    search_roots: Vec<String>,
    folder_title: String,
    items: Vec<RegroupPlaylistItem>,
) -> Result<RegroupPlaylistResult, String> {
    let roots: Vec<PathBuf> = search_roots
        .into_iter()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .map(|s| allow_library_path(&app, &s))
        .collect::<Result<_, _>>()?;
    if roots.is_empty() {
        return Err("No download folders to search.".into());
    }
    let primary = roots
        .first()
        .cloned()
        .ok_or_else(|| "No download folder.".to_string())?;
    if !primary.is_dir() {
        return Err("Download directory does not exist.".into());
    }
    let folder_name = sanitize_playlist_folder_name_regroup(&folder_title);
    let dest_dir = primary.join(&folder_name);
    std::fs::create_dir_all(&dest_dir).map_err(|e| e.to_string())?;

    let mut moved = 0u32;
    let mut skipped = 0u32;
    let mut not_found = 0u32;
    let mut failed = 0u32;
    let mut errors: Vec<String> = Vec::new();

    for item in items {
        let Some(source_id) = item
            .source_id
            .as_ref()
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
        else {
            not_found += 1;
            continue;
        };
        let mut src: Option<PathBuf> = None;
        for root in &roots {
            if let Some(p) = find_root_media_by_source_id(root, source_id) {
                src = Some(p);
                break;
            }
        }
        let Some(src) = src else {
            not_found += 1;
            continue;
        };
        if src.parent().map(|p| p == dest_dir).unwrap_or(false) {
            skipped += 1;
            continue;
        }
        let ext = src
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("mp4");
        let safe_title = sanitize_playlist_folder_name_regroup(&item.title);
        let dest_name = format!("{:02} - {}.{}", item.index.max(1), safe_title, ext);
        let dest_path = dest_dir.join(&dest_name);
        match move_media_bundle(&src, &dest_path) {
            Ok(warnings) => {
                moved += 1;
                errors.extend(warnings);
            }
            Err(e) => {
                failed += 1;
                errors.push(e);
            }
        }
    }
    errors.truncate(MAX_ERRORS);

    Ok(RegroupPlaylistResult {
        moved,
        skipped,
        not_found,
        failed,
        errors,
        folder_path: dest_dir.to_string_lossy().to_string(),
    })
}

#[cfg(test)]
mod tests {
    use super::move_media_bundle;

    #[test]
    fn moves_media_with_sidecars_and_refuses_existing_destination() {
        let d = std::env::temp_dir().join(format!("ruforge-regroup-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        let thumbs = d.join(crate::utils::THUMB_DIR_NAME).join("clip");
        std::fs::create_dir_all(&thumbs).unwrap();
        std::fs::write(thumbs.join("poster.jpg"), b"p").unwrap();
        std::fs::write(d.join("clip.mp4"), b"m").unwrap();
        std::fs::write(d.join("clip.info.json"), b"{}").unwrap();
        std::fs::write(d.join("clip.en.vtt"), b"WEBVTT").unwrap();
        let dest = d.join("List").join("01 - Clip.mp4");
        std::fs::create_dir_all(dest.parent().unwrap()).unwrap();

        let warnings = move_media_bundle(&d.join("clip.mp4"), &dest).unwrap();
        assert!(warnings.is_empty(), "{warnings:?}");
        let list = d.join("List");
        assert!(list.join("01 - Clip.info.json").is_file());
        assert!(list.join("01 - Clip.en.vtt").is_file());
        assert!(list.join(crate::utils::THUMB_DIR_NAME).join("01 - Clip").join("poster.jpg").is_file());
        assert!(!d.join("clip.mp4").exists());

        std::fs::write(d.join("other.mp4"), b"o").unwrap();
        assert!(move_media_bundle(&d.join("other.mp4"), &dest).is_err());
        assert_eq!(std::fs::read(&dest).unwrap(), b"m");
        assert!(d.join("other.mp4").is_file());
        let _ = std::fs::remove_dir_all(&d);
    }
}
