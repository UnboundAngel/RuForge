//! First-run priority phase: while the full walk is still running, build a small
//! set of entries worth showing first (most played music, then newest files) so
//! the library is not an empty spinner. Skipped whenever a snapshot cache loaded.

use std::collections::HashSet;
use std::path::{Path, PathBuf};

use tauri::{AppHandle, Emitter, Manager};

use crate::commands::gallery::{
    gallery_skip_subdirectory, is_walkable_media_file, scan_media_file_direct, GalleryEntry, LIBRARY_MAX_VISITED,
};
use crate::commands::media::normalize_media_key;
use crate::dir_walk::VisitBudget;

use super::library_state::LibraryState;

pub const PRIORITY_READY_EVENT: &str = "library-priority-ready";
const PLAYED_PICKS: usize = 24;
const TOTAL_PICKS: usize = 48;
pub(crate) const ADD_CAP: usize = 24;
// The walk allows 5 nested folders under each bucket child; one more covers the bucket level.
const MAX_DEPTH: u8 = 6;

fn collect_media_paths(dir: &Path, depth: u8, budget: &mut VisitBudget, out: &mut Vec<PathBuf>) {
    if depth > MAX_DEPTH {
        return;
    }
    for entry in budget.sorted_entries(dir).unwrap_or_default() {
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        let path = entry.path();
        if kind.is_dir() {
            if !gallery_skip_subdirectory(&entry.file_name().to_string_lossy()) {
                collect_media_paths(&path, depth + 1, budget, out);
            }
            continue;
        }
        let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("");
        if kind.is_file() && is_walkable_media_file(&path, ext) {
            out.push(path);
        }
    }
}

/// Media files under the roots using the walk's skip rules, without reading any metadata.
pub(crate) fn enumerate_media_paths(roots: &[String]) -> Vec<PathBuf> {
    let mut out = Vec::new();
    for root in roots {
        collect_media_paths(Path::new(root), 0, &mut VisitBudget::new(LIBRARY_MAX_VISITED), &mut out);
    }
    out
}

fn created_secs(path: &Path) -> u64 {
    std::fs::metadata(path).map(|m| crate::utils::added_secs(&m)).unwrap_or(0)
}

fn pick_paths(app: &AppHandle, paths: Vec<PathBuf>) -> Vec<PathBuf> {
    let mut picked: Vec<PathBuf> = Vec::new();
    let mut taken: HashSet<String> = HashSet::new();

    if let Ok(snapshot) = crate::commands::music_listen_log::music_listen_get_snapshot(app.clone()) {
        let by_key: std::collections::HashMap<String, &PathBuf> = paths
            .iter()
            .map(|p| (normalize_media_key(&p.to_string_lossy()), p))
            .collect();
        let mut stats: Vec<_> = snapshot.stats.iter().filter(|s| s.play_count > 0).collect();
        stats.sort_by(|a, b| b.play_count.cmp(&a.play_count));
        for stat in stats {
            if picked.len() >= PLAYED_PICKS {
                break;
            }
            let key = normalize_media_key(&stat.path);
            if let Some(p) = by_key.get(&key) {
                if taken.insert(key) {
                    picked.push((*p).clone());
                }
            }
        }
    }

    let mut newest: Vec<(u64, PathBuf)> = paths
        .into_iter()
        .filter(|p| !taken.contains(&normalize_media_key(&p.to_string_lossy())))
        .map(|p| (created_secs(&p), p))
        .collect();
    newest.sort_by(|a, b| b.0.cmp(&a.0));
    for (_, p) in newest {
        if picked.len() >= TOTAL_PICKS {
            break;
        }
        picked.push(p);
    }
    picked
}

fn build_entries(paths: &[PathBuf]) -> Vec<GalleryEntry> {
    paths
        .iter()
        .filter_map(|p| scan_media_file_direct(p).ok())
        .map(|file| GalleryEntry::Media { file })
        .collect()
}

/// Builds the priority set and publishes it. No-op when the full walk already landed.
pub(crate) async fn run_phase(app: AppHandle) {
    let Some(lib) = app.try_state::<LibraryState>() else {
        return;
    };
    let started = std::time::Instant::now();
    let roots = lib.effective_roots().await;
    let app2 = app.clone();
    let built = tokio::task::spawn_blocking(move || {
        let paths = enumerate_media_paths(&roots);
        let total = paths.len();
        let entries = build_entries(&pick_paths(&app2, paths));
        (total, entries)
    })
    .await;
    let Ok((total, entries)) = built else {
        return;
    };
    let count = entries.len();
    if lib.publish_priority(&app, entries, false).await {
        crate::rf_log!(
            "library.scan",
            log::Level::Info,
            "priority phase {}ms: {count} of {total} files",
            started.elapsed().as_millis()
        );
    }
}

/// Frontend-reported in-progress videos; they outrank everything the phase picked.
pub(crate) async fn add_paths(
    app: &AppHandle,
    lib: &LibraryState,
    paths: Vec<String>,
) -> Result<(), String> {
    if lib.is_desktop_ready().await {
        return Ok(());
    }
    let mut allowed: Vec<PathBuf> = Vec::new();
    for raw in paths.into_iter().take(ADD_CAP * 2) {
        let p = PathBuf::from(&raw);
        let Ok(canonical) = p.canonicalize() else {
            continue;
        };
        let ext = p.extension().and_then(|s| s.to_str()).unwrap_or("");
        if canonical.is_file() && is_walkable_media_file(&p, ext) && lib.is_root_allowed(&canonical).await {
            allowed.push(p);
        }
        if allowed.len() >= ADD_CAP {
            break;
        }
    }
    if allowed.is_empty() {
        return Ok(());
    }
    let known = lib.priority_keys();
    allowed.retain(|p| !known.contains(&normalize_media_key(&p.to_string_lossy())));
    let entries = tokio::task::spawn_blocking(move || build_entries(&allowed))
        .await
        .map_err(|e| e.to_string())?;
    lib.publish_priority(app, entries, true).await;
    Ok(())
}

pub(crate) fn emit_ready(app: &AppHandle) {
    let _ = app.emit(PRIORITY_READY_EVENT, ());
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    #[test]
    fn enumeration_skips_symlink_loops_and_linked_files() {
        let root = tempfile::tempdir().unwrap();
        let sub = root.path().join("Music").join("Song");
        std::fs::create_dir_all(&sub).unwrap();
        std::fs::write(sub.join("a.mp3"), b"x").unwrap();
        std::os::unix::fs::symlink(root.path(), sub.join("loop")).unwrap();
        std::os::unix::fs::symlink(sub.join("a.mp3"), root.path().join("linked.mp3")).unwrap();
        let found = enumerate_media_paths(&[root.path().to_string_lossy().into_owned()]);
        assert_eq!(found, [sub.join("a.mp3")]);
    }
}
