use std::path::{Path, PathBuf};
use std::time::SystemTime;

use tauri::AppHandle;

use crate::commands::media::extract_frames;
use crate::commands::musicmeta::find_recent_audio_files;
use crate::download_artifacts::{trash_job_files, JobArtifacts};
use crate::utils::is_media_ext;

use super::is_video_scrub_ext;

/// Where yt-dlp wrote files for this job: playlist subfolder if template has a fixed prefix, else output root.
pub(super) fn post_download_diag_listing_root(output_dir: &Path, filename_template_eff: &str) -> std::path::PathBuf {
    if let Some((first, _)) = filename_template_eff.split_once('/') {
        if !first.is_empty() && !first.contains('%') {
            return output_dir.join(first);
        }
    }
    output_dir.to_path_buf()
}

/// Log paths (relative to `root`) for files under `root` modified on/after `since` (with slack for clock skew).
pub(super) fn log_post_download_files_written(root: &Path, since: SystemTime) {
    const SLACK_SECS: u64 = 15;
    let cutoff = since
        .checked_sub(std::time::Duration::from_secs(SLACK_SECS))
        .unwrap_or(since);

    let mut rel_paths: Vec<String> = Vec::new();

    fn walk(
        dir: &Path,
        root: &Path,
        depth: u32,
        max_depth: u32,
        cutoff: SystemTime,
        out: &mut Vec<String>,
    ) {
        if depth > max_depth {
            return;
        }
        let Ok(rd) = std::fs::read_dir(dir) else {
            return;
        };
        for ent in rd.flatten() {
            let p = ent.path();
            let rel = p
                .strip_prefix(root)
                .map(|x| x.display().to_string())
                .unwrap_or_else(|_| p.display().to_string());
            if p.is_dir() {
                walk(&p, root, depth + 1, max_depth, cutoff, out);
            } else if p.is_file() {
                let recent = std::fs::metadata(&p)
                    .and_then(|m| m.modified())
                    .map(|t| t >= cutoff)
                    .unwrap_or(true);
                if recent {
                    out.push(rel);
                }
            }
        }
    }

    if !root.is_dir() {
        crate::rf_log!(
            "download.post",
            log::Level::Info,
            "post-download file list skipped (not a directory): {}",
            root.display()
        );
        return;
    }

    walk(root, root, 0, 8, cutoff, &mut rel_paths);
    rel_paths.sort();
    crate::rf_log!(
        "download.post",
        log::Level::Info,
        "post-download files under {} (count={}, mtime cutoff ~{}s before job start): {:?}",
        root.display(),
        rel_paths.len(),
        SLACK_SECS,
        rel_paths
    );
}

pub(super) fn collect_recent_video_paths(root: &Path, since: SystemTime) -> Vec<PathBuf> {
    const SLACK_SECS: u64 = 15;
    let cutoff = since
        .checked_sub(std::time::Duration::from_secs(SLACK_SECS))
        .unwrap_or(since);

    let mut out: Vec<PathBuf> = Vec::new();

    fn walk(
        dir: &Path,
        depth: u32,
        max_depth: u32,
        cutoff: SystemTime,
        out: &mut Vec<PathBuf>,
    ) {
        if depth > max_depth {
            return;
        }
        let Ok(rd) = std::fs::read_dir(dir) else {
            return;
        };
        for ent in rd.flatten() {
            let p = ent.path();
            if p.is_dir() {
                walk(&p, depth + 1, max_depth, cutoff, out);
                continue;
            }
            if !p.is_file() {
                continue;
            }
            let ext = p
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("")
                .to_ascii_lowercase();
            if !is_media_ext(&ext) || !is_video_scrub_ext(&ext) {
                continue;
            }
            let stem = p.file_stem().and_then(|s| s.to_str()).unwrap_or("");
            if crate::commands::gallery::is_ytdlp_stream_intermediate_stem(stem) {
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

    if root.is_dir() {
        walk(root, 0, 8, cutoff, &mut out);
    }
    out.sort();
    out
}

fn is_ytdlp_temp_merge_path(path: &Path) -> bool {
    path.file_stem()
        .and_then(|s| s.to_str())
        .map(|stem| stem.ends_with(".temp"))
        .unwrap_or(false)
}

fn pick_best_recent_video_output(paths: Vec<PathBuf>) -> Option<PathBuf> {
    paths
        .into_iter()
        .filter(|p| !is_ytdlp_temp_merge_path(p))
        .max_by_key(|p| {
            let stem = p.file_stem().and_then(|s| s.to_str()).unwrap_or("");
            let has_stream_suffix =
                crate::commands::comments_sidecar::strip_ytdlp_stream_suffix(stem) != stem;
            (
                !has_stream_suffix,
                std::fs::metadata(p).and_then(|m| m.modified()).ok(),
            )
        })
}

fn pick_best_recent_audio_output(paths: Vec<PathBuf>) -> Option<PathBuf> {
    paths.into_iter().max_by_key(|p| std::fs::metadata(p).and_then(|m| m.modified()).ok())
}

/// Per-job file yt-dlp appends each final path to (`--print-to-file after_move:filepath`).
pub(super) fn printed_paths_file(job_id: &str) -> PathBuf {
    let safe: String = job_id
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
        .collect();
    std::env::temp_dir().join(format!("ruforge-dl-{safe}.txt"))
}

/// The FILE argument of `--print-to-file` is an output template, so a literal `%` must be doubled.
pub(super) fn escape_output_template(path: &Path) -> String {
    path.to_string_lossy().replace('%', "%%")
}

/// Final paths yt-dlp reported, oldest first, keeping only files that still exist.
fn read_printed_paths(contents: &str) -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = Vec::new();
    for line in contents.lines().map(str::trim).filter(|l| !l.is_empty()) {
        let p = PathBuf::from(line);
        if p.is_file() && !out.contains(&p) {
            out.push(p);
        }
    }
    out
}

pub(super) fn take_printed_paths(file: &Path) -> Vec<PathBuf> {
    let paths = std::fs::read_to_string(file)
        .map(|c| read_printed_paths(&c))
        .unwrap_or_default();
    let _ = std::fs::remove_file(file);
    paths
}

pub(super) fn resolve_finished_download_output_path(
    listing_root: &Path,
    since: SystemTime,
    audio_only: bool,
) -> Option<PathBuf> {
    if audio_only {
        let paths = find_recent_audio_files(listing_root, since);
        return pick_best_recent_audio_output(paths);
    }
    let paths = collect_recent_video_paths(listing_root, since);
    pick_best_recent_video_output(paths)
}

pub(super) async fn trash_partial_extractions(artifacts: &JobArtifacts, reported: &[PathBuf]) {
    let artifacts = artifacts.clone();
    let reported = reported.to_vec();
    let _ = tokio::task::spawn_blocking(move || {
        trash_job_files(&artifacts.partial_extractions(&reported), "partial audio extraction");
    })
    .await;
}

const SCRUB_PREVIEW_CONCURRENCY: usize = 3;

pub(super) fn spawn_scrub_previews_for_recent_videos(
    app: AppHandle,
    listing_root: PathBuf,
    since: SystemTime,
) {
    tokio::spawn(async move {
        let paths = tokio::task::spawn_blocking(move || {
            collect_recent_video_paths(&listing_root, since)
        })
        .await
        .unwrap_or_default();
        use futures_util::stream::{self, StreamExt};
        stream::iter(paths)
            .map(|path| {
                let app = app.clone();
                async move {
                    let path_str = path.to_string_lossy().to_string();
                    let _ = extract_frames(app, path_str, Some(true)).await;
                }
            })
            .buffer_unordered(SCRUB_PREVIEW_CONCURRENCY)
            .collect::<Vec<_>>()
            .await;
    });
}

#[cfg(test)]
mod finish_output_path_tests {
    use super::*;
    use std::fs;
    use std::thread;
    use std::time::{Duration, SystemTime};

    #[test]
    fn pick_video_output_skips_temp_when_final_exists() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let root = tmp.path();
        let since = SystemTime::now();
        thread::sleep(Duration::from_millis(20));
        let final_path = root.join("clip.mp4");
        fs::write(&final_path, b"x").expect("write final");
        let temp_path = root.join("clip.temp.mp4");
        fs::write(&temp_path, b"x").expect("write temp");

        let picked = resolve_finished_download_output_path(root, since, false)
            .expect("expected final video path");
        assert_eq!(picked, final_path);
    }

    #[test]
    fn pick_audio_output_prefers_newest() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let root = tmp.path();
        let since = SystemTime::now();
        thread::sleep(Duration::from_millis(20));
        let older = root.join("a.m4a");
        fs::write(&older, b"x").expect("write older");
        thread::sleep(Duration::from_millis(20));
        let newer = root.join("b.m4a");
        fs::write(&newer, b"x").expect("write newer");

        let picked = resolve_finished_download_output_path(root, since, true)
            .expect("expected audio path");
        assert_eq!(picked, newer);
    }
}

#[cfg(test)]
mod printed_paths_tests {
    use super::*;

    #[test]
    fn escapes_percent_for_the_output_template() {
        assert_eq!(escape_output_template(Path::new("/tmp/100%/a.txt")), "/tmp/100%%/a.txt");
    }

    #[test]
    fn keeps_existing_paths_in_order_without_duplicates() {
        let dir = std::env::temp_dir().join(format!("ruforge-printed-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let a = dir.join("a.m4a");
        let b = dir.join("b.m4a");
        std::fs::write(&a, b"x").unwrap();
        std::fs::write(&b, b"x").unwrap();
        let contents = format!(
            "{}\n\n{}\n{}\n{}\n",
            a.display(),
            dir.join("gone.m4a").display(),
            b.display(),
            a.display()
        );
        assert_eq!(read_printed_paths(&contents), vec![a.clone(), b.clone()]);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn job_ids_become_safe_file_names() {
        let name = printed_paths_file("job/../1:2").file_name().unwrap().to_string_lossy().into_owned();
        assert_eq!(name, "ruforge-dl-job____1_2.txt");
    }
}
