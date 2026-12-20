use std::path::{Path, PathBuf};

use crate::utils::is_audio_only_ext;

use super::{has_lyrics, negative_cache_fresh, read_sidecar, sidecar_path_for};

/// Walk audio files under roots (same rules as backfill). Cap with `limit` when set.
pub const LIBRARY_SAMPLE_SEED: u64 = 0x4C52_434C_4942; // "LRCLIB"

#[derive(Debug, Clone, Copy)]
pub enum LibraryAudioSample {
    /// First N paths after a full recursive sort (legacy / reproducible prefix).
    SortedPrefix,
    /// Shuffle with a fixed seed, then take N.
    Random { seed: u64 },
}

pub fn collect_library_audio_limited(
    roots: &[String],
    limit: Option<usize>,
    sample: LibraryAudioSample,
) -> Vec<PathBuf> {
    let mut all = library_audio_files(roots);
    match sample {
        LibraryAudioSample::SortedPrefix => {
            if let Some(n) = limit {
                all.truncate(n.min(all.len()));
            }
        }
        LibraryAudioSample::Random { seed } => {
            use rand::rngs::StdRng;
            use rand::{Rng, SeedableRng};
            let mut rng = StdRng::seed_from_u64(seed);
            for i in (1..all.len()).rev() {
                let j = rng.gen_range(0..=i);
                all.swap(i, j);
            }
            if let Some(n) = limit {
                all.truncate(n.min(all.len()));
            }
        }
    }
    all
}

fn push_if_audio(path: PathBuf, out: &mut Vec<PathBuf>) {
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if !is_audio_only_ext(&ext) {
        return;
    }
    out.push(path);
}

fn collect_audio_files(dir: &Path, depth: u32, max_depth: u32, out: &mut Vec<PathBuf>) {
    if depth > max_depth || !dir.is_dir() {
        return;
    }
    let Ok(rd) = std::fs::read_dir(dir) else {
        return;
    };
    let mut entries: Vec<PathBuf> = rd.filter_map(|e| e.ok().map(|e| e.path())).collect();
    entries.sort();
    for p in entries {
        let name = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
        if name.starts_with('.') || name == crate::utils::THUMB_DIR_NAME {
            continue;
        }
        if p.is_file() {
            push_if_audio(p, out);
        } else if p.is_dir() {
            collect_audio_files(&p, depth + 1, max_depth, out);
        }
    }
}

pub(super) fn library_audio_files(roots: &[String]) -> Vec<PathBuf> {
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

pub(super) fn needs_fetch(path: &Path, force: bool) -> bool {
    if force {
        return true;
    }
    let Some(parent) = path.parent() else {
        return false;
    };
    let Some(stem) = path.file_stem().and_then(|s| s.to_str()) else {
        return false;
    };
    let sidecar = sidecar_path_for(parent, stem);
    match read_sidecar(&sidecar) {
        None => true,
        Some(dto) => !has_lyrics(&dto) && !negative_cache_fresh(&dto),
    }
}
