use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

use super::trash_failure::{describe_trash_error, still_on_disk_error};
use super::{cancel_ffmpeg_for_video, ffmpeg_slot_for};
use crate::commands::recently_deleted::append_manifest_entry;
use crate::library::path_access::allow_library_path;
use crate::media_bundle::{collect_deletion_paths, prune_empty_dirs_after_media_delete};

/// Cancel any in-flight ffmpeg for this path, then hold the per-video lock across trash
/// so a new probe/sprite job cannot reopen the file between the idle check and delete.
async fn acquire_ffmpeg_lock_for_delete(
    video_path: &str,
) -> Option<tokio::sync::OwnedMutexGuard<()>> {
    cancel_ffmpeg_for_video(video_path).await;
    let slot = ffmpeg_slot_for(video_path).await;
    match tokio::time::timeout(Duration::from_secs(2), slot.lock.clone().lock_owned()).await {
        Ok(guard) => Some(guard),
        Err(_) => {
            cancel_ffmpeg_for_video(video_path).await;
            slot.lock.clone().try_lock_owned().ok()
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteMediaResult {
    pub removed: bool,
    pub already_missing: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub sidecar_warnings: Vec<String>,
}

fn delete_title_from_path(video_path: &Path) -> String {
    video_path
        .file_stem()
        .and_then(|s| s.to_str())
        .map(|s| s.replace('_', " "))
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Media".to_string())
}

/// Tests swap this for a fake so they never depend on the host's mounts or touch the real trash.
type TrashOne<'a> = &'a dyn Fn(&Path) -> Result<(), trash::Error>;

fn system_trash(path: &Path) -> Result<(), trash::Error> {
    trash::delete(path)
}

fn trash_paths(paths: &[PathBuf], trash_one: TrashOne) -> Vec<String> {
    let mut warnings = Vec::new();
    for path in paths {
        if !path.exists() {
            continue;
        }
        if let Err(e) = trash_one(path) {
            warnings.push(describe_trash_error(path, &e));
        }
    }
    warnings
}

struct TrashedBundle {
    had_media: bool,
    trashed_files: Vec<String>,
    sidecar_warnings: Vec<String>,
}

fn trash_media_bundle(video_file_path: &Path, trash_one: TrashOne) -> Result<TrashedBundle, String> {
    let had_media = video_file_path.is_file();

    let paths = collect_deletion_paths(video_file_path);
    let existing_before: Vec<String> = paths
        .iter()
        .filter(|p| p.exists())
        .map(|p| p.to_string_lossy().into_owned())
        .collect();

    let sidecar_warnings = trash_paths(&paths, trash_one);
    for warning in &sidecar_warnings {
        crate::rf_log!("library.delete", log::Level::Warn, "delete trash: {warning}");
    }

    if had_media && video_file_path.is_file() {
        return Err(still_on_disk_error(video_file_path, &sidecar_warnings));
    }

    let trashed_files: Vec<String> = existing_before
        .into_iter()
        .filter(|p| !Path::new(p).exists())
        .collect();

    Ok(TrashedBundle {
        had_media,
        trashed_files,
        sidecar_warnings,
    })
}

fn delete_media_filesystem(app: &AppHandle, video_path: &str) -> Result<DeleteMediaResult, String> {
    let video_file_path = Path::new(video_path);
    if video_file_path.parent().is_none() {
        return Err("Invalid video path".into());
    }

    let TrashedBundle {
        had_media,
        trashed_files,
        sidecar_warnings,
    } = trash_media_bundle(video_file_path, &system_trash)?;
    let already_missing = !had_media;

    prune_empty_dirs_after_media_delete(video_file_path);

    if !trashed_files.is_empty() {
        let title = delete_title_from_path(video_file_path);
        let _ = append_manifest_entry(app, &title, video_path, trashed_files);
    }

    Ok(DeleteMediaResult {
        removed: had_media,
        already_missing,
        sidecar_warnings,
    })
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteMediaBatchProgress {
    pub done: usize,
    pub total: usize,
    pub path: String,
    pub deleted_bytes: u64,
}

pub const DELETE_MEDIA_BATCH_PROGRESS_EVENT: &str = "delete-media-batch-progress";

#[tauri::command]
pub async fn delete_media_batch(app: AppHandle, paths: Vec<String>) -> Result<u64, String> {
    let total = paths.len();
    let mut deleted_bytes: u64 = 0;
    for (index, video_path) in paths.into_iter().enumerate() {
        allow_library_path(&app, &video_path)?;
        if let Ok(meta) = std::fs::metadata(&video_path) {
            if meta.is_file() {
                deleted_bytes = deleted_bytes.saturating_add(meta.len());
            }
        }
        delete_media(app.clone(), video_path.clone()).await?;
        let _ = app.emit(
            DELETE_MEDIA_BATCH_PROGRESS_EVENT,
            DeleteMediaBatchProgress {
                done: index + 1,
                total,
                path: video_path,
                deleted_bytes,
            },
        );
    }
    Ok(deleted_bytes)
}

#[tauri::command]
pub async fn delete_media(
    app: AppHandle,
    video_path: String,
) -> Result<DeleteMediaResult, String> {
    allow_library_path(&app, &video_path)?;
    let _ffmpeg_hold = acquire_ffmpeg_lock_for_delete(&video_path).await;
    let result = delete_media_filesystem(&app, &video_path)?;
    if let Some(lib) = app.try_state::<crate::library::LibraryState>() {
        lib.forget_media_paths(&app, std::slice::from_ref(&video_path))
            .await;
    }
    Ok(result)
}

#[cfg(test)]
mod delete_media_tests {
    use super::*;
    use crate::media_bundle::collect_deletion_paths;
    use crate::utils::{POSTER_FILE, THUMB_DIR_NAME};
    use std::sync::atomic::{AtomicUsize, Ordering};

    /// Moves each item into `trash_dir` under a unique name, like a real trash would.
    fn fake_trash(trash_dir: &Path) -> impl Fn(&Path) -> Result<(), trash::Error> + '_ {
        let n = AtomicUsize::new(0);
        move |path: &Path| {
            let dest = trash_dir.join(n.fetch_add(1, Ordering::Relaxed).to_string());
            std::fs::rename(path, dest)
                .map_err(|e| trash::Error::Unknown { description: e.to_string() })
        }
    }

    fn write_fixture(dir: &Path) -> PathBuf {
        let item_dir = dir.join("Videos").join("My Clip");
        std::fs::create_dir_all(&item_dir).unwrap();
        let media = item_dir.join("clip.mkv");
        std::fs::write(&media, b"video-payload").unwrap();
        std::fs::write(item_dir.join("clip.info.json"), br#"{"id":"x"}"#).unwrap();
        std::fs::write(item_dir.join("clip.vtt"), b"WEBVTT\n").unwrap();
        std::fs::write(item_dir.join("clip.jpg"), b"thumb").unwrap();
        std::fs::write(item_dir.join("clip.sponsorblock.json"), br#"{"segments":[]}"#).unwrap();
        std::fs::write(item_dir.join("clip.comments.json"), br#"{"comments":[]}"#).unwrap();
        let thumb_dir = item_dir.join(THUMB_DIR_NAME).join("clip");
        std::fs::create_dir_all(&thumb_dir).unwrap();
        std::fs::write(thumb_dir.join(POSTER_FILE), b"poster").unwrap();
        media
    }

    #[test]
    fn collect_deletion_paths_includes_full_sidecar_set() {
        let dir = tempfile::tempdir().unwrap();
        let media = write_fixture(dir.path());
        let paths = collect_deletion_paths(&media);
        assert!(paths.iter().any(|p| p.ends_with("clip.comments.json")));
        assert!(paths.iter().any(|p| p.ends_with(POSTER_FILE)));
    }

    #[test]
    fn delete_media_trashes_video_sidecars_and_prunes_empty_dirs() {
        let dir = tempfile::tempdir().unwrap();
        let media = write_fixture(dir.path());
        let item_dir = media.parent().unwrap();
        let trash_dir = tempfile::tempdir().unwrap();
        let bundle = trash_media_bundle(&media, &fake_trash(trash_dir.path())).unwrap();
        assert!(bundle.had_media);
        assert!(bundle.sidecar_warnings.is_empty(), "{:?}", bundle.sidecar_warnings);
        assert_eq!(bundle.trashed_files.len(), 7, "{:?}", bundle.trashed_files);
        prune_empty_dirs_after_media_delete(&media);
        assert!(!media.exists());
        assert!(!item_dir.join("clip.info.json").exists());
        assert!(!item_dir.join("clip.vtt").exists());
        assert!(!item_dir.join("clip.jpg").exists());
        assert!(!item_dir.join("clip.sponsorblock.json").exists());
        assert!(!item_dir.join("clip.comments.json").exists());
        assert!(!item_dir.join(THUMB_DIR_NAME).exists());
        assert!(!item_dir.exists());
    }

    #[test]
    fn delete_media_already_missing_still_trashes_sidecars() {
        let dir = tempfile::tempdir().unwrap();
        let media = write_fixture(dir.path());
        let item_dir = media.parent().unwrap();
        std::fs::remove_file(&media).unwrap();
        let trash_dir = tempfile::tempdir().unwrap();
        let bundle = trash_media_bundle(&media, &fake_trash(trash_dir.path())).unwrap();
        assert!(!bundle.had_media);
        assert!(bundle.sidecar_warnings.is_empty(), "{:?}", bundle.sidecar_warnings);
        prune_empty_dirs_after_media_delete(&media);
        assert!(!item_dir.join("clip.info.json").exists());
        assert!(!item_dir.join(THUMB_DIR_NAME).exists());
        assert!(!item_dir.exists());
    }

    #[test]
    fn trash_five_media_bundles_wall_time() {
        let dir = tempfile::tempdir().unwrap();
        let mut medias = Vec::new();
        for i in 0..5 {
            let item_dir = dir.path().join("Videos").join(format!("Clip {i}"));
            std::fs::create_dir_all(&item_dir).unwrap();
            let media = item_dir.join("clip.mkv");
            std::fs::write(&media, vec![0u8; 64 * 1024]).unwrap();
            std::fs::write(item_dir.join("clip.info.json"), br#"{"id":"x"}"#).unwrap();
            std::fs::write(item_dir.join("clip.jpg"), b"thumb").unwrap();
            medias.push(media);
        }
        let trash_dir = tempfile::tempdir().unwrap();
        let trash_one = fake_trash(trash_dir.path());
        let started = std::time::Instant::now();
        for media in &medias {
            let paths = collect_deletion_paths(media);
            let warnings = trash_paths(&paths, &trash_one);
            assert!(warnings.is_empty(), "{warnings:?}");
            prune_empty_dirs_after_media_delete(media);
        }
        let elapsed = started.elapsed();
        eprintln!("trash_five_media_bundles_wall_time: {elapsed:?}");
        assert!(elapsed.as_secs() < 30, "unexpectedly slow trash: {elapsed:?}");
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    #[test]
    fn delete_media_without_usable_trash_keeps_file_and_reports_no_trash() {
        let dir = tempfile::tempdir().unwrap();
        let media = write_fixture(dir.path());
        let no_trash = |_: &Path| {
            Err(trash::Error::FileSystem {
                path: "/.Trash-1000".into(),
                source: std::io::Error::from_raw_os_error(libc::EACCES),
            })
        };
        let err = trash_media_bundle(&media, &no_trash).err().unwrap();
        assert!(err.starts_with(super::super::trash_failure::NO_TRASH_PREFIX), "{err}");
        assert!(!err.contains("another process"), "{err}");
        assert!(media.is_file());
        assert!(media.with_extension("jpg").is_file());
    }
}
