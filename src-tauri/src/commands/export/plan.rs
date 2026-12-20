use std::collections::HashSet;
use std::path::{Path, PathBuf};

use crate::media_bundle::{collect_sidecar_sources, thumb_dir_candidates};
use crate::utils::{is_media_ext, THUMB_DIR_NAME};

const SCAN_MAX_DEPTH: u8 = 5;

#[derive(Clone, Copy, PartialEq, Eq)]
enum SelectionKind {
    File,
    Dir,
}

#[derive(Clone)]
struct SelectionAnchor {
    path: PathBuf,
    kind: SelectionKind,
}

pub(super) struct MediaCopyJob {
    src_media: PathBuf,
    anchor: SelectionAnchor,
}

#[derive(Clone)]
pub(super) struct PlannedJob {
    pub(super) src_media: PathBuf,
    pub(super) dest_media: PathBuf,
    pub(super) relative_path: String,
    pub(super) source_path_hint: String,
}

fn gallery_skip_subdirectory(folder_name: &str) -> bool {
    folder_name.starts_with('.') || folder_name == THUMB_DIR_NAME
}

pub(super) fn canonical_path_key(path: &Path) -> PathBuf {
    path.canonicalize().unwrap_or_else(|_| path.to_path_buf())
}

fn path_component_count(path: &Path) -> usize {
    path.components().count()
}

pub fn canonical_path_dedup(paths: Vec<PathBuf>) -> Vec<PathBuf> {
    let mut keyed: Vec<(PathBuf, PathBuf)> = paths
        .into_iter()
        .map(|p| {
            let key = canonical_path_key(&p);
            (key, p)
        })
        .collect();

    keyed.sort_by(|a, b| {
        path_component_count(&a.0)
            .cmp(&path_component_count(&b.0))
            .then_with(|| a.0.cmp(&b.0))
    });

    let mut kept: Vec<PathBuf> = Vec::new();
    let mut kept_keys: Vec<PathBuf> = Vec::new();
    let mut seen_exact: HashSet<PathBuf> = HashSet::new();

    for (key, original) in keyed {
        if !seen_exact.insert(key.clone()) {
            continue;
        }
        let dominated = kept_keys.iter().any(|k| {
            k != &key && k.is_dir() && key.starts_with(k) && key != *k
        });
        if !dominated {
            kept_keys.push(key);
            kept.push(original);
        }
    }

    kept
}

fn collect_media_files_under(dir: &Path, depth: u8, out: &mut Vec<PathBuf>) {
    if depth > SCAN_MAX_DEPTH {
        return;
    }
    let Ok(rd) = std::fs::read_dir(dir) else {
        return;
    };
    let mut entries: Vec<PathBuf> = rd.filter_map(|e| e.ok().map(|e| e.path())).collect();
    entries.sort_by(|a, b| {
        a.file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .to_lowercase()
            .cmp(
                &b.file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .to_lowercase(),
            )
    });
    for path in entries {
        if path.is_dir() {
            let fname = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
            if !gallery_skip_subdirectory(fname) {
                collect_media_files_under(&path, depth + 1, out);
            }
            continue;
        }
        let ext = path.extension().and_then(|s| s.to_str()).unwrap_or("");
        if is_media_ext(ext) {
            out.push(path);
        }
    }
}

pub(super) fn expand_selections(
    selections: &[PathBuf],
    warnings: &mut Vec<String>,
) -> (Vec<MediaCopyJob>, Vec<(PathBuf, PathBuf)>) {
    let mut jobs: Vec<MediaCopyJob> = Vec::new();
    let mut extras: Vec<(PathBuf, PathBuf)> = Vec::new();

    for sel in selections {
        if sel.is_dir() {
            let anchor = SelectionAnchor {
                path: sel.clone(),
                kind: SelectionKind::Dir,
            };
            let mut media = Vec::new();
            collect_media_files_under(sel, 0, &mut media);
            if media.is_empty() {
                warnings.push(format!("No media files under folder: {}", sel.display()));
            }
            for src in media {
                jobs.push(MediaCopyJob {
                    src_media: src,
                    anchor: anchor.clone(),
                });
            }
            let folder_jpg = sel.join("folder.jpg");
            if folder_jpg.is_file() {
                let folder_name = sel
                    .file_name()
                    .map(|n| n.to_owned())
                    .unwrap_or_else(|| std::ffi::OsString::from("playlist"));
                extras.push((folder_jpg, PathBuf::from(folder_name).join("folder.jpg")));
            }
            continue;
        }

        if !sel.is_file() {
            warnings.push(format!("Path not found or not a file: {}", sel.display()));
            continue;
        }

        let ext = sel.extension().and_then(|s| s.to_str()).unwrap_or("");
        if !is_media_ext(ext) {
            warnings.push(format!("Not a supported media file: {}", sel.display()));
            continue;
        }

        jobs.push(MediaCopyJob {
            src_media: sel.clone(),
            anchor: SelectionAnchor {
                path: sel.clone(),
                kind: SelectionKind::File,
            },
        });
    }

    (jobs, extras)
}

fn relative_path_within_anchor(src: &Path, anchor: &SelectionAnchor) -> PathBuf {
    match anchor.kind {
        SelectionKind::Dir => {
            let folder_name = anchor
                .path
                .file_name()
                .map(|n| PathBuf::from(n))
                .unwrap_or_else(|| PathBuf::from("export"));
            let rel = src
                .strip_prefix(&anchor.path)
                .map(PathBuf::from)
                .unwrap_or_else(|_| {
                    src.file_name()
                        .map(PathBuf::from)
                        .unwrap_or_default()
                });
            folder_name.join(rel)
        }
        SelectionKind::File => src
            .file_name()
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("media")),
    }
}

fn parent_folder_name(path: &Path) -> String {
    path.parent()
        .and_then(|p| p.file_name())
        .and_then(|n| n.to_str())
        .unwrap_or("export")
        .to_string()
}

fn fix_collision_resolution(tentative: &mut [(PlannedJob, PathBuf)], bundle_root: &Path) {
    let mut claimed: HashSet<PathBuf> = HashSet::new();

    for (planned, rel) in tentative.iter_mut() {
        let mut rel_path = rel.clone();
        let mut dest_media = bundle_root.join(&rel_path);
        let mut n = 2usize;

        while claimed.contains(&rel_path) {
            let stem = dest_media
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("media");
            let ext = dest_media.extension().and_then(|e| e.to_str());
            let parent = dest_media.parent().unwrap_or_else(|| Path::new(""));
            let new_stem = format!("{stem} ({n})");
            n += 1;
            let mut new_name = new_stem;
            if let Some(e) = ext {
                new_name.push('.');
                new_name.push_str(e);
            }
            dest_media = parent.join(&new_name);
            rel_path = dest_media
                .strip_prefix(bundle_root)
                .unwrap_or(&dest_media)
                .to_path_buf();
        }

        claimed.insert(rel_path.clone());
        planned.dest_media = dest_media;
        planned.relative_path = rel_path.to_string_lossy().replace('\\', "/");
        *rel = rel_path;
    }
}

pub(super) fn plan_destination_jobs_v2(
    jobs: Vec<MediaCopyJob>,
    bundle_root: &Path,
) -> Vec<PlannedJob> {
    let parent_names: HashSet<String> = jobs
        .iter()
        .filter(|j| matches!(j.anchor.kind, SelectionKind::File))
        .map(|j| parent_folder_name(&j.src_media))
        .collect();
    let disambiguate_file_parents = parent_names.len() > 1;

    let mut tentative: Vec<(PlannedJob, PathBuf)> = jobs
        .into_iter()
        .map(|job| {
            let mut rel = relative_path_within_anchor(&job.src_media, &job.anchor);
            if matches!(job.anchor.kind, SelectionKind::File) && disambiguate_file_parents {
                let parent = parent_folder_name(&job.src_media);
                let fname = job
                    .src_media
                    .file_name()
                    .map(PathBuf::from)
                    .unwrap_or_default();
                rel = PathBuf::from(parent).join(fname);
            }
            let dest_media = bundle_root.join(&rel);
            let planned = PlannedJob {
                src_media: job.src_media.clone(),
                dest_media,
                relative_path: rel.to_string_lossy().replace('\\', "/"),
                source_path_hint: job.src_media.to_string_lossy().to_string(),
            };
            (planned, rel)
        })
        .collect();

    fix_collision_resolution(&mut tentative, bundle_root);
    tentative.into_iter().map(|(p, _)| p).collect()
}

fn count_dir_files(dir: &Path) -> u32 {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return 0;
    };
    let mut n = 0u32;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            n = n.saturating_add(count_dir_files(&path));
        } else if path.is_file() {
            n += 1;
        }
    }
    n
}

fn dir_tree_bytes(dir: &Path) -> u64 {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return 0;
    };
    let mut total = 0u64;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            total = total.saturating_add(dir_tree_bytes(&path));
        } else if let Ok(m) = std::fs::metadata(&path) {
            total = total.saturating_add(m.len());
        }
    }
    total
}

fn count_write_targets_for_job(job: &PlannedJob) -> u32 {
    let Some(parent) = job.src_media.parent() else {
        return 1;
    };
    let Some(stem) = job.src_media.file_stem().and_then(|s| s.to_str()) else {
        return 1;
    };
    let mut n = 1u32;
    n += collect_sidecar_sources(parent, stem).len() as u32;
    for thumb in thumb_dir_candidates(parent, stem) {
        n = n.saturating_add(count_dir_files(&thumb));
    }
    n
}

fn sidecar_and_thumb_bytes(parent: &Path, stem: &str) -> u64 {
    let mut total = 0u64;
    for p in collect_sidecar_sources(parent, stem) {
        if let Ok(m) = std::fs::metadata(&p) {
            total = total.saturating_add(m.len());
        }
    }
    for thumb in thumb_dir_candidates(parent, stem) {
        total = total.saturating_add(dir_tree_bytes(&thumb));
    }
    total
}

pub(super) fn preflight_bytes(jobs: &[PlannedJob], extras: &[(PathBuf, PathBuf)]) -> u64 {
    let mut total = 0u64;
    for job in jobs {
        if let Ok(m) = std::fs::metadata(&job.src_media) {
            total = total.saturating_add(m.len());
        }
        if let Some(parent) = job.src_media.parent() {
            let stem = job
                .src_media
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("");
            total = total.saturating_add(sidecar_and_thumb_bytes(parent, stem));
        }
    }
    for (src, _) in extras {
        if let Ok(m) = std::fs::metadata(src) {
            total = total.saturating_add(m.len());
        }
    }
    total
}

pub(super) fn preflight_file_total(jobs: &[PlannedJob], extras: &[(PathBuf, PathBuf)]) -> u32 {
    let job_files: u32 = jobs.iter().map(count_write_targets_for_job).sum();
    job_files.saturating_add(extras.len() as u32)
}

pub(super) fn preflight_video_bytes(jobs: &[PlannedJob]) -> u64 {
    let mut total = 0u64;
    for job in jobs {
        if let Ok(m) = std::fs::metadata(&job.src_media) {
            total = total.saturating_add(m.len());
        }
    }
    total
}
