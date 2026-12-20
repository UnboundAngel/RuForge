//! Process-wide memo of everything the scan derives from a media file's sidecars
//! (yt-dlp info.json, musicmeta.json, embedded tags). A hit costs a few `stat`
//! calls instead of a multi-MB JSON parse plus a lofty probe. Persisted to the app
//! cache dir so the first walk after launch is mostly hits too.

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

use serde::{Deserialize, Serialize};

use crate::commands::gallery::resolve_info_json_path;
use crate::commands::media::normalize_media_key;
use crate::utils::THUMB_DIR_NAME;

use super::sidecar_parse::{
    extract_music_meta, info_fields_from_json, read_canonical_meta, read_info_json, CanonicalMeta,
    InfoFields, MusicMeta,
};
use super::snapshot_cache::write_atomic;
use super::source_tag::detect_source;
use super::youtube_meta::{youtube_source_meta, YoutubeSourceMeta};

const INDEX_FILE: &str = "library-sidecar-index.json";
const INDEX_VERSION: u32 = 3;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
struct Stamp {
    mtime: u64,
    size: u64,
}

fn stamp_of(md: &std::fs::Metadata) -> Stamp {
    let mtime = md
        .modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(0);
    Stamp { mtime, size: md.len() }
}

fn stamp_path(p: &Path) -> Option<Stamp> {
    std::fs::metadata(p).ok().map(|m| stamp_of(&m))
}

/// Everything `MediaFile` takes from sidecars and tags.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub(crate) struct SidecarFields {
    pub info: InfoFields,
    pub youtube: Option<YoutubeSourceMeta>,
    pub music: MusicMeta,
    pub canonical: CanonicalMeta,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Entry {
    media: Stamp,
    info: Option<(String, Stamp)>,
    musicmeta: Option<Stamp>,
    fields: SidecarFields,
}

#[derive(Default)]
struct Index {
    entries: HashMap<String, Entry>,
    seen: HashSet<String>,
    dirty: bool,
    hits: u64,
    misses: u64,
}

#[derive(Serialize, Deserialize)]
struct IndexFile {
    v: u32,
    entries: HashMap<String, Entry>,
}

#[derive(Serialize)]
struct IndexFileRef<'a> {
    v: u32,
    entries: &'a HashMap<String, Entry>,
}

fn index() -> &'static Mutex<Index> {
    static INDEX: OnceLock<Mutex<Index>> = OnceLock::new();
    INDEX.get_or_init(|| Mutex::new(Index::default()))
}

fn cover_still_there(fields: &SidecarFields) -> bool {
    fields
        .music
        .embedded_cover_path
        .as_deref()
        .map_or(true, |p| Path::new(p).is_file())
}

/// Sidecar-derived fields for one media file. Parses info.json at most once and
/// feeds every consumer from that value.
pub(crate) fn fields_for(
    path: &Path,
    metadata: &std::fs::Metadata,
    parent: &Path,
    stem: &str,
    audio: bool,
) -> SidecarFields {
    let key = normalize_media_key(&path.to_string_lossy());
    let media = stamp_of(metadata);
    let info_path = resolve_info_json_path(parent, stem);
    let info = info_path
        .as_ref()
        .and_then(|p| stamp_path(p).map(|s| (p.to_string_lossy().to_string(), s)));
    let musicmeta = if audio {
        stamp_path(&parent.join(format!("{stem}.musicmeta.json")))
    } else {
        None
    };

    {
        let mut idx = index().lock().unwrap_or_else(|e| e.into_inner());
        idx.seen.insert(key.clone());
        let hit = idx
            .entries
            .get(&key)
            .filter(|e| e.media == media && e.info == info && e.musicmeta == musicmeta)
            .filter(|e| cover_still_there(&e.fields))
            .map(|e| e.fields.clone());
        if let Some(fields) = hit {
            idx.hits += 1;
            return fields;
        }
    }

    let json = info_path.as_deref().and_then(read_info_json);
    let (music, canonical) = if audio {
        (
            extract_music_meta(path, json.as_ref(), &parent.join(THUMB_DIR_NAME), stem),
            read_canonical_meta(parent, stem),
        )
    } else {
        (MusicMeta::default(), CanonicalMeta::default())
    };
    let info_fields = match json.as_ref() {
        Some(j) => info_fields_from_json(j),
        None => InfoFields {
            source: Some(detect_source(None, None, None, false)),
            ..InfoFields::default()
        },
    };
    let fields = SidecarFields {
        info: info_fields,
        youtube: json.as_ref().and_then(youtube_source_meta),
        music,
        canonical,
    };

    let mut idx = index().lock().unwrap_or_else(|e| e.into_inner());
    idx.misses += 1;
    idx.dirty = true;
    idx.entries.insert(
        key,
        Entry { media, info, musicmeta, fields: fields.clone() },
    );
    fields
}

/// Replace the in-memory index with the persisted one. Missing or corrupt files
/// leave it empty. Returns the number of entries loaded.
pub(crate) fn load(cache_dir: &Path) -> usize {
    let Ok(data) = std::fs::read(cache_dir.join(INDEX_FILE)) else {
        return 0;
    };
    let file: IndexFile = match serde_json::from_slice(&data) {
        Ok(f) => f,
        Err(e) => {
            crate::rf_log!("library.cache", log::Level::Debug, "sidecar index ignored: {e}");
            return 0;
        }
    };
    if file.v != INDEX_VERSION {
        return 0;
    }
    let n = file.entries.len();
    index().lock().unwrap_or_else(|e| e.into_inner()).entries = file.entries;
    n
}

pub(crate) fn begin_walk() {
    let mut idx = index().lock().unwrap_or_else(|e| e.into_inner());
    idx.seen.clear();
    idx.hits = 0;
    idx.misses = 0;
}

/// Drop entries the walk did not see, persist when anything changed, and return
/// (hits, misses) for the walk.
pub(crate) async fn finish_walk(cache_dir: Option<PathBuf>) -> (u64, u64) {
    tokio::task::spawn_blocking(move || {
        let (stats, bytes) = {
            let mut idx = index().lock().unwrap_or_else(|e| e.into_inner());
            let before = idx.entries.len();
            let Index { entries, seen, .. } = &mut *idx;
            entries.retain(|k, _| seen.contains(k));
            if entries.len() != before {
                idx.dirty = true;
            }
            let stats = (idx.hits, idx.misses);
            let bytes = if idx.dirty && cache_dir.is_some() {
                idx.dirty = false;
                serde_json::to_vec(&IndexFileRef { v: INDEX_VERSION, entries: &idx.entries }).ok()
            } else {
                None
            };
            (stats, bytes)
        };
        if let (Some(dir), Some(bytes)) = (cache_dir, bytes) {
            if let Err(e) = write_atomic(&dir.join(INDEX_FILE), &bytes) {
                crate::rf_log!("library.cache", log::Level::Warn, "sidecar index save failed: {e}");
                index().lock().unwrap_or_else(|e| e.into_inner()).dirty = true;
            }
        }
        stats
    })
    .await
    .unwrap_or((0, 0))
}
