use std::collections::HashSet;
use std::fs::DirEntry;
use std::path::Path;

use super::{
    compare_media_playlist_order, dedupe_gallery_entries, dedupe_media_files,
    gallery_skip_subdirectory, is_walkable_media_file, GalleryEntry, MediaFile, PlaylistCollection,
};
use crate::commands::media::list_scrub_sprite_paths_for_video;
use crate::commands::media::scrub_sprites_complete_for_path;
use crate::dir_walk::VisitBudget;
use crate::library::path_access::allow_path;
use crate::library::sidecar_index::{self, SidecarFields};
use crate::utils::{added_secs, is_audio_only_ext, is_item_bucket, is_playlist_bucket, primary_vtt_sidecar, thumb_dir_for_stem, POSTER_FILE};

fn is_scrub_sprite_video_ext(ext: &str) -> bool {
    matches!(ext.to_ascii_lowercase().as_str(), "mp4" | "mkv" | "webm")
}

/// Entries one library root walk may visit. Far above any real library with its sidecars, so it
/// only stops a root that holds a whole disk or a bind mount loop.
pub(crate) const LIBRARY_MAX_VISITED: usize = 500_000;

fn is_dir_entry(entry: &DirEntry) -> bool {
    entry.file_type().is_ok_and(|t| t.is_dir())
}

fn is_file_entry(entry: &DirEntry) -> bool {
    entry.file_type().is_ok_and(|t| t.is_file())
}

fn scan_media_recursive(dir_path: &Path, depth: u8, budget: &mut VisitBudget) -> Vec<MediaFile> {
    if depth > 5 {
        return vec![];
    }

    let mut files = vec![];
    for entry in budget.sorted_entries(dir_path).unwrap_or_default() {
        let path = entry.path();
        if is_dir_entry(&entry) {
            let fname = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
            if !gallery_skip_subdirectory(fname) {
                files.extend(scan_media_recursive(&path, depth + 1, budget));
            }
            continue;
        }
        if !is_file_entry(&entry) {
            continue;
        }

        let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("");
        if !is_walkable_media_file(&path, ext) {
            continue;
        }

        match scan_media_file_direct(&path) {
            Ok(file) => files.push(file),
            Err(_) => continue,
        }
    }
    if files.len() >= 2 {
        files.sort_by(compare_media_playlist_order);
    }
    dedupe_media_files(files)
}

/// Scan one root directory. Internal ingestion primitive: the only callers are
/// `library::scanner` (canonical multi-root index) and the single-folder neighbor
/// lookup used by player auto-advance. Not a `#[tauri::command]`; nothing outside
/// Rust may trigger an ad hoc filesystem scan directly.
pub fn scan_gallery_dir(dir: &str) -> Result<Vec<GalleryEntry>, String> {
    let dir_path = Path::new(dir);
    if !dir_path.exists() {
        return Ok(vec![]);
    }

    let mut budget = VisitBudget::new(LIBRARY_MAX_VISITED);
    let mut out: Vec<GalleryEntry> = Vec::new();
    for entry in budget.sorted_entries(dir_path).map_err(|e| e.to_string())? {
        let path = entry.path();
        let fname = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
        if gallery_skip_subdirectory(fname) {
            continue;
        }

        if is_file_entry(&entry) {
            let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("");
            if is_walkable_media_file(&path, ext) {
                let media = scan_media_file_direct(&path)?;
                out.push(GalleryEntry::Media { file: media });
            }
        } else if is_dir_entry(&entry) {
            if is_item_bucket(fname) {
                // Videos / Music / Movies / Shows: each child dir = one item container.
                out.extend(scan_item_bucket_dir(&path, &mut budget)?);
            } else if is_playlist_bucket(fname) {
                // Playlists: each child dir = one playlist entry.
                out.extend(scan_playlist_bucket_dir(&path, &mut budget));
            } else if let Some(playlist) = build_playlist_entry(&path, fname, &mut budget) {
                // Legacy flat layout: subdir with media becomes a playlist stack.
                out.push(playlist);
            }
        }
    }
    if budget.exhausted() {
        log::warn!("[library] stopped walking {dir} after {LIBRARY_MAX_VISITED} entries");
    }

    Ok(dedupe_gallery_entries(out))
}

/// Canonical multi-root ingestion: scans every root, drops exact-path duplicates
/// (overlapping roots), then collapses same-item duplicates across roots (e.g. a
/// video that exists in both the internal vault and a user-added scan dir). This
/// is the sole entry point `library::scanner` uses to build the desktop snapshot;
/// no other layer walks these directories independently.
pub fn build_gallery_entries_for_roots(roots: &[String]) -> Result<Vec<GalleryEntry>, String> {
    let mut combined: Vec<GalleryEntry> = Vec::new();
    for root in roots {
        combined.extend(scan_gallery_dir(root)?);
    }

    let mut seen_paths: HashSet<String> = HashSet::new();
    let deduped_by_path: Vec<GalleryEntry> = combined
        .into_iter()
        .filter(|entry| {
            let path = match entry {
                GalleryEntry::Media { file } => file.path.clone(),
                GalleryEntry::Playlist { playlist } => playlist.path.clone(),
            };
            seen_paths.insert(path)
        })
        .collect();

    Ok(dedupe_gallery_entries(deduped_by_path))
}

/// Single-folder scan for player auto-advance neighbor lookup (e.g. "what else is
/// in this bucket folder"). Not the library index: a narrow, ad hoc directory read
/// that still goes through the one shared ingestion primitive (`scan_gallery_dir`)
/// rather than a second independent walk.
#[tauri::command]
pub fn scan_dir_for_neighbors(app: tauri::AppHandle, dir: String) -> Result<Vec<GalleryEntry>, String> {
    allow_path(&app, &dir)?;
    scan_gallery_dir(&dir)
}

fn build_playlist_entry(dir: &Path, name: &str, budget: &mut VisitBudget) -> Option<GalleryEntry> {
    let items = scan_media_recursive(dir, 0, budget);
    if items.is_empty() {
        return None;
    }
    Some(playlist_entry(dir, name, items))
}

fn playlist_entry(dir: &Path, name: &str, items: Vec<MediaFile>) -> GalleryEntry {
    let combined_duration: f64 = items.iter().map(|m| m.duration).sum();
    let folder_jpg = dir.join("folder.jpg");
    let stack_thumb = folder_jpg
        .is_file()
        .then(|| folder_jpg.to_string_lossy().to_string())
        .or_else(|| {
            items.iter().find_map(|it| {
                it.thumbnail_path.clone().or_else(|| it.ruforge_poster_path.clone())
            })
        });
    GalleryEntry::Playlist {
        playlist: PlaylistCollection {
            title: name.to_string(),
            path: dir.to_string_lossy().to_string(),
            item_count: items.len() as u32,
            combined_duration,
            stack_thumbnail_path: stack_thumb,
            items,
        },
    }
}

/// Scan a Videos/Music/Movies/Shows bucket: each child dir = one item.
/// Loose files at bucket root are emitted as flat Media entries.
fn scan_item_bucket_dir(bucket_path: &Path, budget: &mut VisitBudget) -> Result<Vec<GalleryEntry>, String> {
    let mut out = Vec::new();
    for entry in budget.sorted_entries(bucket_path).unwrap_or_default() {
        let path = entry.path();
        let fname = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
        if gallery_skip_subdirectory(fname) {
            continue;
        }
        if is_file_entry(&entry) {
            let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("");
            if is_walkable_media_file(&path, ext) {
                let media = scan_media_file_direct(&path)?;
                out.push(GalleryEntry::Media { file: media });
            }
        } else if is_dir_entry(&entry) {
            let items = scan_media_recursive(&path, 0, budget);
            if items.is_empty() {
                continue;
            }
            if items.len() == 1 {
                out.push(GalleryEntry::Media { file: items.into_iter().next().unwrap() });
            } else {
                // Multiple files in one item folder: degrade gracefully to a small playlist.
                out.push(playlist_entry(&path, fname, items));
            }
        }
    }
    Ok(out)
}

/// Scan a Playlists bucket: each child dir = one playlist entry.
fn scan_playlist_bucket_dir(bucket_path: &Path, budget: &mut VisitBudget) -> Vec<GalleryEntry> {
    let mut out = Vec::new();
    for entry in budget.sorted_entries(bucket_path).unwrap_or_default() {
        let path = entry.path();
        let playlist_name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
        if gallery_skip_subdirectory(playlist_name) || !is_dir_entry(&entry) {
            continue;
        }
        if let Some(playlist) = build_playlist_entry(&path, playlist_name, budget) {
            out.push(playlist);
        }
    }
    out
}

pub(crate) fn scan_media_file_direct(path: &std::path::Path) -> Result<MediaFile, String> {
    let metadata = std::fs::metadata(path).map_err(|e| e.to_string())?;
    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("");
    let parent = path.parent().unwrap_or(std::path::Path::new(""));

    let thumbnail_path = ["jpg", "webp"].iter().find_map(|&e| {
        let p = parent.join(format!("{}.{}", stem, e));
        if p.is_file() {
            Some(p.to_string_lossy().to_string())
        } else {
            None
        }
    });

    let ruforge_poster_path = {
        let p = thumb_dir_for_stem(parent, stem).join(POSTER_FILE);
        if p.is_file() {
            Some(p.to_string_lossy().to_string())
        } else {
            None
        }
    };

    let subtitle_path = primary_vtt_sidecar(parent, stem).map(|p| p.to_string_lossy().to_string());

    let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("");
    let audio = is_audio_only_ext(ext);
    let SidecarFields { info, youtube, music, canonical } =
        sidecar_index::fields_for(path, &metadata, parent, stem, audio);
    let duration = info.duration;

    let created = added_secs(&metadata);

    let scrub_sprites_complete = if audio || !is_scrub_sprite_video_ext(ext) {
        true
    } else {
        scrub_sprites_complete_for_path(path, duration)
    };

    let scrub_sprite_paths = if audio || !is_scrub_sprite_video_ext(ext) {
        Vec::new()
    } else {
        list_scrub_sprite_paths_for_video(path)
    };

    Ok(MediaFile {
        name: info.metadata_title.unwrap_or_else(|| stem.to_string()),
        path: path.to_string_lossy().to_string(),
        size: metadata.len(),
        created,
        duration,
        thumbnail_path,
        ruforge_poster_path,
        subtitle_path,
        chapters: info.chapters,
        download_metadata_hint: info.download_metadata_hint,
        source_url: info.source_url,
        source_id: info.source_id,
        playlist_index: info.playlist_index,
        source: info.source,
        artist: music.artist,
        album: music.album,
        album_artist: music.album_artist,
        track_no: music.track_no,
        embedded_cover_path: music.embedded_cover_path,
        canonical_artist: canonical.artist,
        canonical_album: canonical.album,
        canonical_title: canonical.title,
        year: canonical.year,
        mb_release_id: canonical.mb_release_id,
        match_confidence: canonical.match_confidence,
        scrub_sprites_complete,
        scrub_sprite_paths,
        youtube,
    })
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    #[test]
    fn a_symlink_loop_in_a_root_is_not_walked() {
        let root = tempfile::tempdir().unwrap();
        let item = root.path().join("Music").join("Song");
        std::fs::create_dir_all(&item).unwrap();
        std::fs::write(item.join("a.mp3"), b"x").unwrap();
        std::os::unix::fs::symlink(root.path(), item.join("loop")).unwrap();
        std::os::unix::fs::symlink(item.join("a.mp3"), root.path().join("linked.mp3")).unwrap();
        let entries = scan_gallery_dir(&root.path().to_string_lossy()).unwrap();
        let paths: Vec<String> = entries
            .iter()
            .map(|e| match e {
                GalleryEntry::Media { file } => file.path.clone(),
                GalleryEntry::Playlist { playlist } => playlist.path.clone(),
            })
            .collect();
        assert_eq!(paths, [item.join("a.mp3").to_string_lossy().into_owned()]);
    }
}
