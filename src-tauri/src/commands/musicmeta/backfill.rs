use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use tauri::{AppHandle, Emitter};

use super::{
    enrich_music_meta_path, read_sidecar, sidecar_needs_artist_tags, sidecar_path_for, EnrichMode,
    EnrichOpts, MusicMetaBackfillProgress, MusicMetaSidecarDto,
};
use crate::library::path_access::{allow_path, allowed_roots};
use crate::media_bundle::strip_ytdlp_stream_suffix;
use crate::utils::{is_audio_only_ext, THUMB_DIR_NAME};

// ---- Library traversal for backfill --------------------------------------

fn push_if_audio(path: PathBuf, out: &mut Vec<PathBuf>) {
    let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("").to_ascii_lowercase();
    if !is_audio_only_ext(&ext) {
        return;
    }
    let stem = match path.file_stem().and_then(|s| s.to_str()) {
        Some(s) => s.to_string(),
        None => return,
    };
    if strip_ytdlp_stream_suffix(&stem) != stem.as_str() {
        return;
    }
    out.push(path);
}

fn collect_audio_files(dir: &Path, depth: u32, max_depth: u32, out: &mut Vec<PathBuf>) {
    if depth > max_depth || !dir.is_dir() {
        return;
    }
    let Ok(rd) = std::fs::read_dir(dir) else { return; };
    let mut entries: Vec<PathBuf> = rd.filter_map(|e| e.ok().map(|e| e.path())).collect();
    entries.sort();

    for p in entries {
        let name = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
        if name.starts_with('.') || name == THUMB_DIR_NAME {
            continue;
        }
        if p.is_file() {
            push_if_audio(p, out);
        } else if p.is_dir() {
            collect_audio_files(&p, depth + 1, max_depth, out);
        }
    }
}

fn library_audio_files(roots: &[String]) -> Vec<PathBuf> {
    let mut out = Vec::new();
    for root in roots {
        let p = PathBuf::from(root.trim());
        if p.is_dir() {
            collect_audio_files(&p, 0, 12, &mut out);
        }
    }
    out.sort();
    out.dedup();
    out
}

/// Find audio files modified after `since` under `dir` (used for post-download hook).
pub fn find_recent_audio_files(dir: &Path, since: SystemTime) -> Vec<PathBuf> {
    const SLACK: u64 = 15;
    let cutoff = since.checked_sub(Duration::from_secs(SLACK)).unwrap_or(since);
    let mut out = Vec::new();
    walk_recent_audio(dir, cutoff, 0, 6, &mut out);
    out
}

fn walk_recent_audio(dir: &Path, cutoff: SystemTime, depth: u32, max: u32, out: &mut Vec<PathBuf>) {
    if depth > max || !dir.is_dir() {
        return;
    }
    let Ok(rd) = std::fs::read_dir(dir) else { return; };
    for e in rd.flatten() {
        let p = e.path();
        let name = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
        if name.starts_with('.') || name == THUMB_DIR_NAME {
            continue;
        }
        if p.is_dir() {
            walk_recent_audio(&p, cutoff, depth + 1, max, out);
        } else if p.is_file() {
            let ext = p.extension().and_then(|s| s.to_str()).unwrap_or("").to_ascii_lowercase();
            if !is_audio_only_ext(&ext) {
                continue;
            }
            let recent = std::fs::metadata(&p)
                .and_then(|m| m.modified())
                .map(|t| t >= cutoff)
                .unwrap_or(true);
            if recent {
                out.push(p);
            }
        }
    }
}

// ---- Tauri commands ------------------------------------------------------

/// Enrich a single audio file. Idempotent; skips if sidecar exists unless force=true.
#[tauri::command]
pub async fn ensure_music_meta(
    app: AppHandle,
    media_path: String,
    force: Option<bool>,
    artist_tags: Option<bool>,
) -> bool {
    let Ok(media) = allow_path(&app, &media_path) else {
        return false;
    };
    enrich_music_meta_path(
        &app,
        &media,
        EnrichMode::Full {
            force: force.unwrap_or(false),
        },
        EnrichOpts {
            artist_tags: artist_tags.unwrap_or(true),
        },
    )
    .await
}

/// Read the enrichment sidecar for a file (for the song detail page).
#[tauri::command]
pub async fn read_music_meta(app: AppHandle, media_path: String) -> Option<MusicMetaSidecarDto> {
    let media = allow_path(&app, &media_path).ok()?;
    let parent = media.parent()?;
    let stem = media.file_stem()?.to_str()?;
    let sidecar = sidecar_path_for(parent, stem);
    read_sidecar(&sidecar)
}

/// Scan library audio: full enrich for missing sidecars, then patch artist tags on legacy sidecars.
/// When `force` is true, re-runs full enrichment on ALL audio files even if a sidecar already
/// exists. Use this after an album-resolution priority fix to correct already-written sidecars
/// without deleting files.
/// Emits `music-meta-backfill-progress` with {done, total, currentTitle}.
#[tauri::command]
pub async fn backfill_music_meta(
    app: AppHandle,
    roots: Vec<String>,
    force: Option<bool>,
) -> Result<u32, String> {
    let force = force.unwrap_or(false);
    let all = library_audio_files(&allowed_roots(&app, &roots));
    let backfill_opts = EnrichOpts { artist_tags: true };

    let mut to_enrich_full: Vec<PathBuf> = Vec::new();
    let mut needs_tag_patch: Vec<PathBuf> = Vec::new();

    for p in all {
        let Some(parent) = p.parent() else { continue };
        let Some(stem) = p.file_stem().and_then(|s| s.to_str()) else { continue };
        let sp = sidecar_path_for(parent, stem);
        if force || !sp.is_file() {
            to_enrich_full.push(p);
            continue;
        }
        if read_sidecar(&sp)
            .map(|dto| sidecar_needs_artist_tags(&dto))
            .unwrap_or(false)
        {
            needs_tag_patch.push(p);
        }
    }

    let total = (to_enrich_full.len() + needs_tag_patch.len()) as u32;
    let mut done: u32 = 0;
    let mut enriched: u32 = 0;

    let _ = app.emit(
        "music-meta-backfill-progress",
        MusicMetaBackfillProgress {
            done,
            total,
            current_title: None,
        },
    );

    for path in &to_enrich_full {
        let title = path.file_stem().and_then(|s| s.to_str()).map(String::from);
        if enrich_music_meta_path(
            &app,
            path,
            EnrichMode::Full { force },
            backfill_opts,
        )
        .await
        {
            enriched += 1;
        }
        done += 1;
        let _ = app.emit(
            "music-meta-backfill-progress",
            MusicMetaBackfillProgress {
                done,
                total,
                current_title: title,
            },
        );
    }

    for path in &needs_tag_patch {
        let title = path.file_stem().and_then(|s| s.to_str()).map(String::from);
        if enrich_music_meta_path(
            &app,
            path,
            EnrichMode::ArtistTagsOnly,
            backfill_opts,
        )
        .await
        {
            enriched += 1;
        }
        done += 1;
        let _ = app.emit(
            "music-meta-backfill-progress",
            MusicMetaBackfillProgress {
                done,
                total,
                current_title: title,
            },
        );
    }

    Ok(enriched)
}
