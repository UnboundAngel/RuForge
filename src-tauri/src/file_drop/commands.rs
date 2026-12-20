use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::State;

use crate::dir_walk::VisitBudget;
use crate::library::LibraryState;
use crate::path_guard::is_broad_root;
use crate::utils::is_audio_only_ext;

use super::FileDropState;

const IMAGE_EXTS: &[&str] = &["png", "jpg", "jpeg", "webp", "gif", "bmp", "avif"];
const MAX_DEPTH: u8 = 8;
// A whole drive dropped by accident should not stall the drop for minutes, so the walk is capped
// by entries visited, not just by songs found.
const MAX_FILES: usize = 5000;
const MAX_VISITED: usize = 50_000;

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DroppedFolder {
    path: String,
    name: String,
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DropExpansion {
    /// Audio files in drop order, folders walked depth first and sorted by name.
    audio: Vec<String>,
    images: Vec<String>,
    folders: Vec<DroppedFolder>,
    /// Folders the library does not scan yet; adding them links the songs in place.
    new_roots: Vec<String>,
}

fn ext_of(p: &Path) -> String {
    p.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase()
}

#[cfg(windows)]
fn hidden_or_system(meta: &std::fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    const HIDDEN: u32 = 0x2;
    const SYSTEM: u32 = 0x4;
    meta.file_attributes() & (HIDDEN | SYSTEM) != 0
}

#[cfg(not(windows))]
fn hidden_or_system(_: &std::fs::Metadata) -> bool {
    false
}

struct Walk {
    audio: Vec<String>,
    budget: VisitBudget,
}

impl Walk {
    fn full(&self) -> bool {
        self.audio.len() >= MAX_FILES || self.budget.exhausted()
    }

    fn dir(&mut self, dir: &Path, depth: u8) {
        if depth > MAX_DEPTH || self.full() {
            return;
        }
        let Ok(entries) = self.budget.sorted_entries(dir) else {
            return;
        };
        for entry in entries {
            if entry.file_name().to_string_lossy().starts_with('.') {
                continue;
            }
            let Ok(meta) = entry.metadata() else {
                continue;
            };
            if hidden_or_system(&meta) {
                continue;
            }
            let path = entry.path();
            if meta.is_dir() {
                self.dir(&path, depth + 1);
            } else if is_audio_only_ext(&ext_of(&path)) {
                self.audio.push(path.to_string_lossy().into_owned());
            }
            if self.full() {
                return;
            }
        }
    }
}

fn expand(paths: Vec<String>) -> (DropExpansion, Vec<PathBuf>) {
    let mut out = DropExpansion::default();
    let mut walk = Walk { audio: Vec::new(), budget: VisitBudget::new(MAX_VISITED) };
    let mut roots: Vec<PathBuf> = Vec::new();
    for raw in paths {
        let p = PathBuf::from(&raw);
        if p.is_dir() {
            let name = p
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_else(|| raw.clone());
            walk.dir(&p, 0);
            out.folders.push(DroppedFolder { path: raw, name });
            roots.push(p);
        } else if p.is_file() {
            let ext = ext_of(&p);
            if is_audio_only_ext(&ext) {
                walk.audio.push(raw);
                if let Some(parent) = p.parent() {
                    roots.push(parent.to_path_buf());
                }
            } else if IMAGE_EXTS.contains(&ext.as_str()) {
                out.images.push(raw);
            }
        }
    }
    out.audio = walk.audio;
    (out, roots)
}

/// Sorts the files of a parked drop into audio (folders expanded), images and folders, and lists
/// the folders the library would have to start scanning for those songs to resolve. `None` while
/// the drop has not reached the host yet. Paths only ever come from the drop itself, never from
/// the caller.
#[tauri::command]
pub async fn expand_drop(
    drops: State<'_, FileDropState>,
    library: State<'_, LibraryState>,
    id: String,
) -> Result<Option<DropExpansion>, String> {
    let Some(paths) = drops.take(&id) else {
        return Ok(None);
    };
    let (mut out, roots) = tauri::async_runtime::spawn_blocking(move || expand(paths))
        .await
        .map_err(|e| e.to_string())?;
    let mut seen: Vec<PathBuf> = Vec::new();
    for root in roots {
        let Ok(canonical) = root.canonicalize() else {
            continue;
        };
        if seen.contains(&canonical) || is_broad_root(&canonical) {
            continue;
        }
        seen.push(canonical.clone());
        if !library.is_root_allowed(&canonical).await {
            out.new_roots.push(root.to_string_lossy().into_owned());
        }
    }
    Ok(Some(out))
}
