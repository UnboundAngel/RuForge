//! Remembers every folder the storage scan has seen, so a rescan only reads folders that changed.
//!
//! A folder's modified time moves when a file inside it is added, removed or renamed, which is what
//! the thumbnail and probe caches do. It does not move when a file grows in place (a log being
//! appended), so small folders are always read again; only big ones are trusted on their time.
//!
//! Filesystems stamp times in ticks (a few ms on ext4, a second or two on others), so a change in
//! the same tick as the last read leaves the time unchanged. A time is trusted only if the folder
//! had already been still for [`SETTLE_NS`] when it was read.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

/// Folders with fewer direct files than this are read every time; reading them costs less than
/// being wrong about a growing log.
const TRUST_MTIME_FROM_FILES: u32 = 64;

/// Longer than the coarsest common timestamp tick (FAT's two seconds).
const SETTLE_NS: u64 = 2_000_000_000;

#[derive(Serialize, Deserialize, Clone, Default)]
pub struct FolderSig {
    mtime_ns: u64,
    /// Wall clock when the folder was read; indexes saved before this field read as 0 (never trusted).
    #[serde(default)]
    read_at_ns: u64,
    file_count: u32,
    file_bytes: u64,
    subdirs: Vec<String>,
}

pub type FolderIndex = HashMap<String, FolderSig>;

#[cfg(windows)]
fn is_link(meta: &std::fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;
    meta.file_type().is_symlink() || meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0
}

#[cfg(not(windows))]
fn is_link(meta: &std::fs::Metadata) -> bool {
    meta.file_type().is_symlink()
}

fn epoch_ns(t: std::io::Result<SystemTime>) -> u64 {
    t.ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map_or(0, |d| u64::try_from(d.as_nanos()).unwrap_or(u64::MAX))
}

fn mtime_ns(meta: &std::fs::Metadata) -> u64 {
    epoch_ns(meta.modified())
}

fn trusts(prev: &FolderSig, stamp: u64) -> bool {
    prev.mtime_ns == stamp
        && prev.file_count >= TRUST_MTIME_FROM_FILES
        && prev.read_at_ns.saturating_sub(stamp) >= SETTLE_NS
}

/// Shared across the scan threads so the cap holds for the whole scan, not per folder.
pub struct Budget(AtomicUsize);

impl Budget {
    pub fn new(entries: usize) -> Self {
        Self(AtomicUsize::new(entries))
    }

    fn take(&self, n: usize) -> bool {
        self.0
            .fetch_update(Ordering::Relaxed, Ordering::Relaxed, |left| left.checked_sub(n))
            .is_ok()
    }

    pub fn spent(&self) -> bool {
        self.0.load(Ordering::Relaxed) == 0
    }
}

fn read_folder(path: &Path, mtime_ns: u64, read_at_ns: u64, budget: &Budget) -> FolderSig {
    let mut sig = FolderSig { mtime_ns, read_at_ns, ..FolderSig::default() };
    let Ok(read) = std::fs::read_dir(path) else { return sig };
    for entry in read.flatten() {
        if !budget.take(1) {
            break;
        }
        // On Windows this comes from the directory listing itself: no extra open per file.
        let Ok(meta) = entry.metadata() else { continue };
        if is_link(&meta) {
            continue;
        }
        if meta.is_dir() {
            sig.subdirs.push(entry.file_name().to_string_lossy().into_owned());
        } else if meta.is_file() {
            sig.file_count = sig.file_count.saturating_add(1);
            sig.file_bytes = sig.file_bytes.saturating_add(meta.len());
        }
    }
    sig
}

/// Bytes under `root`, reading only folders whose signature changed since `old`.
/// Every folder visited lands in `new`, so folders that disappeared drop out of the index.
pub fn tree_bytes(root: &Path, old: &FolderIndex, new: &mut FolderIndex, budget: &Budget) -> u64 {
    tree_bytes_at(root, old, new, budget, epoch_ns(Ok(SystemTime::now())))
}

fn tree_bytes_at(root: &Path, old: &FolderIndex, new: &mut FolderIndex, budget: &Budget, now_ns: u64) -> u64 {
    let mut total = 0u64;
    let mut stack: Vec<PathBuf> = vec![root.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let Ok(meta) = std::fs::symlink_metadata(&dir) else { continue };
        if is_link(&meta) {
            continue;
        }
        if meta.is_file() {
            total = total.saturating_add(meta.len());
            continue;
        }
        if !meta.is_dir() || !budget.take(1) {
            continue;
        }
        let key = dir.to_string_lossy().into_owned();
        let stamp = mtime_ns(&meta);
        let sig = match old.get(&key) {
            Some(prev) if trusts(prev, stamp) => {
                if !budget.take(prev.file_count as usize) {
                    continue;
                }
                prev.clone()
            }
            _ => read_folder(&dir, stamp, now_ns, budget),
        };
        total = total.saturating_add(sig.file_bytes);
        stack.extend(sig.subdirs.iter().map(|name| dir.join(name)));
        new.insert(key, sig);
    }
    total
}

#[cfg(test)]
mod tests {
    use super::*;

    fn big_folder(tag: &str) -> (PathBuf, PathBuf) {
        let base = std::env::temp_dir().join(format!("rf-sc-index-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        let big = base.join("thumbs");
        std::fs::create_dir_all(&big).unwrap();
        for i in 0..TRUST_MTIME_FROM_FILES {
            std::fs::write(big.join(format!("{i}.webp")), [0u8; 2]).unwrap();
        }
        (base, big)
    }

    /// The remove can land in the same timestamp tick as the writes, so the folder time may not move.
    #[test]
    fn rereads_a_folder_changed_right_after_it_was_read() {
        let (base, big) = big_folder("fresh");
        let expected = u64::from(TRUST_MTIME_FROM_FILES) * 2;
        let mut first = FolderIndex::new();
        assert_eq!(tree_bytes(&base, &FolderIndex::new(), &mut first, &Budget::new(10_000)), expected);

        std::fs::remove_file(big.join("0.webp")).unwrap();
        let mut second = FolderIndex::new();
        assert_eq!(tree_bytes(&base, &first, &mut second, &Budget::new(10_000)), expected - 2);
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn reuses_a_settled_big_folder() {
        let (base, big) = big_folder("settled");
        let expected = u64::from(TRUST_MTIME_FROM_FILES) * 2;
        let later = epoch_ns(Ok(SystemTime::now())) + 2 * SETTLE_NS;
        let mut first = FolderIndex::new();
        assert_eq!(tree_bytes_at(&base, &FolderIndex::new(), &mut first, &Budget::new(10_000), later), expected);

        // Growing a file in place leaves the folder time alone, so a reused signature shows the old size.
        std::fs::write(big.join("1.webp"), [0u8; 10]).unwrap();
        let mut second = FolderIndex::new();
        assert_eq!(tree_bytes_at(&base, &first, &mut second, &Budget::new(10_000), later), expected);

        // A signature read too soon after the folder last changed is never reused.
        let mut early = first.clone();
        early.values_mut().for_each(|sig| sig.read_at_ns = sig.mtime_ns);
        let mut third = FolderIndex::new();
        assert_eq!(tree_bytes_at(&base, &early, &mut third, &Budget::new(10_000), later), expected + 8);
        let _ = std::fs::remove_dir_all(&base);
    }
}
