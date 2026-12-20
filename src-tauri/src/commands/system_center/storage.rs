use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};

use super::storage_index::{tree_bytes, Budget, FolderIndex};

/// Files and folders visited per scan. The cache folders hold thumbnails by the ten thousand,
/// so this caps a pathological tree, not normal use.
const MAX_ENTRIES: usize = 400_000;

/// Lives in local app data, so it is counted under cache like any other rebuildable file.
const SCAN_DIR: &str = "system-center";
const SUMMARY_FILE: &str = "storage.json";
const INDEX_FILE: &str = "storage-index.json";

#[derive(Serialize, Deserialize, Default, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub struct AppStorage {
    pub your_data: u64,
    pub tools: u64,
    pub cache: u64,
    pub probe_cache: u64,
    pub web_data: u64,
    pub logs: u64,
    /// True when a walk hit the entry cap, so totals are a floor.
    pub partial: bool,
}

/// What the tab shows: the totals and when they were measured.
#[derive(Serialize, Deserialize, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub struct StorageScan {
    storage: AppStorage,
    /// Unix milliseconds.
    scanned_at: u64,
}

#[derive(Clone, Copy)]
enum Bucket {
    YourData,
    Tools,
    Cache,
    ProbeCache,
    WebData,
    Logs,
}

fn roaming_bucket(name: &str) -> Bucket {
    match name {
        "bin" => Bucket::Tools,
        "explorer-data" => Bucket::WebData,
        _ => Bucket::YourData,
    }
}

fn local_bucket(name: &str) -> Bucket {
    match name {
        "EBWebView" | "explorer-data" => Bucket::WebData,
        "logs" => Bucket::Logs,
        "ffprobe-hints" => Bucket::ProbeCache,
        _ => Bucket::Cache,
    }
}

impl AppStorage {
    fn add(&mut self, bucket: Bucket, bytes: u64) {
        let slot = match bucket {
            Bucket::YourData => &mut self.your_data,
            Bucket::Tools => &mut self.tools,
            Bucket::Cache => &mut self.cache,
            Bucket::ProbeCache => &mut self.probe_cache,
            Bucket::WebData => &mut self.web_data,
            Bucket::Logs => &mut self.logs,
        };
        *slot = slot.saturating_add(bytes);
    }
}

/// The folders Tauri resolves for the app. Where they sit differs by OS: on Windows cache is local
/// and logs sit inside it; on Linux roaming and local are one folder holding logs, and cache is
/// `~/.cache`; on macOS logs live under `~/Library/Logs`.
pub struct AppDirs {
    pub roaming: PathBuf,
    pub local: PathBuf,
    pub cache: PathBuf,
    pub logs: PathBuf,
}

#[derive(Clone, Copy)]
enum Sort {
    Whole(Bucket),
    ByName(fn(&str) -> Bucket),
}

struct Root<'a> {
    path: &'a Path,
    sort: Sort,
}

impl AppDirs {
    /// Earlier roots win where two coincide, so a shared roaming and local folder sorts as roaming.
    fn roots(&self) -> [Root<'_>; 4] {
        [
            Root { path: &self.roaming, sort: Sort::ByName(roaming_bucket) },
            Root { path: &self.local, sort: Sort::ByName(local_bucket) },
            Root { path: &self.cache, sort: Sort::ByName(local_bucket) },
            Root { path: &self.logs, sort: Sort::Whole(Bucket::Logs) },
        ]
    }
}

/// A root that is another root, or sits inside one, is reached through that one's walk.
fn reached_through_other(roots: &[Root], i: usize) -> bool {
    let me = roots[i].path;
    roots.iter().enumerate().any(|(j, other)| j != i && me.starts_with(other.path) && (me != other.path || j < i))
}

/// A top-level entry that is itself a root takes that root's sorting, so Linux logs inside the
/// shared data folder still count as logs. A root nested deeper stays in its parent's bucket.
fn root_entries(root: &Root, roots: &[Root]) -> Vec<(PathBuf, Bucket)> {
    let bucket_of = match root.sort {
        Sort::Whole(bucket) => return vec![(root.path.to_path_buf(), bucket)],
        Sort::ByName(bucket_of) => bucket_of,
    };
    let Ok(read) = std::fs::read_dir(root.path) else { return Vec::new() };
    read.flatten()
        .flat_map(|entry| {
            let path = entry.path();
            match roots.iter().find(|r| r.path == path) {
                Some(nested) => root_entries(nested, roots),
                None => vec![(path, bucket_of(&entry.file_name().to_string_lossy()))],
            }
        })
        .collect()
}

/// Every top-level folder is its own thread: WebView2's cache and the thumbnail cache are the
/// two big trees, and they no longer wait on each other.
pub fn measure(dirs: &AppDirs, old: &FolderIndex) -> (AppStorage, FolderIndex) {
    let roots = dirs.roots();
    let entries: Vec<(PathBuf, Bucket)> = (0..roots.len())
        .filter(|&i| !reached_through_other(&roots, i))
        .flat_map(|i| root_entries(&roots[i], &roots))
        .collect();
    let budget = Budget::new(MAX_ENTRIES);
    let results: Vec<(Bucket, u64, FolderIndex)> = std::thread::scope(|scope| {
        let handles: Vec<_> = entries
            .iter()
            .map(|(path, bucket)| {
                let budget = &budget;
                scope.spawn(move || {
                    let mut seen = FolderIndex::new();
                    let bytes = tree_bytes(path, old, &mut seen, budget);
                    (*bucket, bytes, seen)
                })
            })
            .collect();
        handles.into_iter().filter_map(|h| h.join().ok()).collect()
    });
    let mut out = AppStorage::default();
    let mut index = FolderIndex::new();
    for (bucket, bytes, seen) in results {
        out.add(bucket, bytes);
        index.extend(seen);
    }
    out.partial = budget.spent();
    (out, index)
}

fn write_atomic(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let tmp = path.with_extension("tmp");
    std::fs::write(&tmp, bytes)?;
    std::fs::rename(&tmp, path)
}

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX))
}

/// The last scan's totals, without touching the disk tree.
pub fn cached(local: &Path) -> Option<StorageScan> {
    let raw = std::fs::read(local.join(SCAN_DIR).join(SUMMARY_FILE)).ok()?;
    serde_json::from_slice(&raw).ok()
}

/// One scan at a time: two at once would race on the saved index and gain nothing.
static SCAN_LOCK: Mutex<()> = Mutex::new(());

/// Rescans against the saved index and saves the result. A missing or broken index just means a
/// full read this time.
pub fn rescan(dirs: &AppDirs) -> StorageScan {
    let _guard = SCAN_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let dir = dirs.local.join(SCAN_DIR);
    let old: FolderIndex = std::fs::read(dir.join(INDEX_FILE))
        .ok()
        .and_then(|raw| serde_json::from_slice(&raw).ok())
        .unwrap_or_default();
    let (storage, index) = measure(dirs, &old);
    let scan = StorageScan { storage, scanned_at: now_ms() };
    if std::fs::create_dir_all(&dir).is_ok() {
        if let Ok(raw) = serde_json::to_vec(&index) {
            let _ = write_atomic(&dir.join(INDEX_FILE), &raw);
        }
        if let Ok(raw) = serde_json::to_vec(&scan) {
            let _ = write_atomic(&dir.join(SUMMARY_FILE), &raw);
        }
    }
    scan
}

#[cfg(test)]
mod tests {
    use super::*;

    fn put(path: &Path, bytes: usize) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, vec![0u8; bytes]).unwrap();
    }

    fn fresh_base(tag: &str) -> PathBuf {
        let base = std::env::temp_dir().join(format!("rf-sc-storage-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        base
    }

    /// (your data, tools, cache, probe cache, web data, logs)
    fn totals(dirs: &AppDirs) -> (u64, u64, u64, u64, u64, u64) {
        let (s, _) = measure(dirs, &FolderIndex::new());
        assert!(!s.partial);
        (s.your_data, s.tools, s.cache, s.probe_cache, s.web_data, s.logs)
    }

    #[test]
    fn windows_layout_counts_local_once_with_logs_inside() {
        let base = fresh_base("win");
        let roaming = base.join("Roaming").join("id");
        let local = base.join("Local").join("id");
        put(&roaming.join("settings.json"), 10);
        put(&roaming.join("bin").join("yt-dlp.exe"), 20);
        put(&local.join("cover-thumbs").join("a.webp"), 30);
        put(&local.join("ffprobe-hints").join("h.json"), 40);
        put(&local.join("EBWebView").join("x"), 50);
        put(&local.join("logs").join("app.log"), 60);
        let dirs = AppDirs { roaming, cache: local.clone(), logs: local.join("logs"), local };
        assert_eq!(totals(&dirs), (10, 20, 30, 40, 50, 60));
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn linux_layout_measures_cache_and_logs_in_the_shared_data_folder() {
        let base = fresh_base("linux");
        let data = base.join("share").join("id");
        let cache = base.join("cache").join("id");
        put(&data.join("settings.json"), 10);
        put(&data.join("bin").join("yt-dlp"), 20);
        put(&data.join("logs").join("app.log"), 60);
        put(&cache.join("cover-thumbs").join("a.webp"), 30);
        put(&cache.join("ffprobe-hints").join("h.json"), 40);
        let dirs = AppDirs { roaming: data.clone(), local: data.clone(), logs: data.join("logs"), cache };
        assert_eq!(totals(&dirs), (10, 20, 30, 40, 0, 60));
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn macos_layout_measures_a_separate_log_folder() {
        let base = fresh_base("mac");
        let data = base.join("Application Support").join("id");
        put(&data.join("settings.json"), 10);
        put(&base.join("Caches").join("id").join("loudness").join("l"), 30);
        put(&base.join("Logs").join("id").join("app.log"), 60);
        let dirs = AppDirs {
            roaming: data.clone(),
            local: data,
            cache: base.join("Caches").join("id"),
            logs: base.join("Logs").join("id"),
        };
        assert_eq!(totals(&dirs), (10, 0, 30, 0, 0, 60));
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn a_root_nested_below_the_top_level_is_counted_once() {
        let base = fresh_base("nested");
        let local = base.join("local");
        put(&local.join("deep").join("logs").join("app.log"), 60);
        let dirs = AppDirs {
            roaming: base.join("roaming"),
            cache: local.clone(),
            logs: local.join("deep").join("logs"),
            local,
        };
        assert_eq!(totals(&dirs), (0, 0, 60, 0, 0, 0));
        let _ = std::fs::remove_dir_all(&base);
    }
}
