//! Drags library media out of RuForge as real files, the same as dragging them out of File Explorer.
//!
//! The page only names which library files it is dragging; every path is re-checked here against the
//! configured library roots, so a webview cannot use this to hand an arbitrary file to another app.

pub mod card_window;
#[cfg(target_os = "linux")]
mod linux_drag;
#[cfg(target_os = "linux")]
mod linux_icon;

#[cfg(target_os = "linux")]
pub use linux_drag::{dragging_out, over_app};

use std::collections::HashSet;
use std::path::{Path, PathBuf};

use tauri::{AppHandle, Webview};

use crate::library::path_access::library_root_set;
use crate::path_guard::RootSet;
use crate::utils::is_media_ext;

/// Far past any hand-made selection; a bigger list is refused whole rather than cut short silently.
const MAX_FILES: usize = 1_000;
/// The shell cannot build an item for a longer path, and the drag crate unwraps that failure.
const MAX_PATH_CHARS: usize = 259;

/// The canonical path without the `\\?\` prefix, the form the shell and drop targets expect.
fn shell_path(canonical: &Path) -> Option<PathBuf> {
    let s = canonical.to_str()?;
    let plain = if let Some(rest) = s.strip_prefix(r"\\?\UNC\") {
        format!(r"\\{rest}")
    } else {
        s.strip_prefix(r"\\?\").unwrap_or(s).to_string()
    };
    // Only the Windows shell has the path limit; Linux paths reach PATH_MAX in bytes.
    (cfg!(not(windows)) || plain.encode_utf16().count() <= MAX_PATH_CHARS).then(|| PathBuf::from(plain))
}

/// The media check runs on the canonical path: a link inside the library named `.mp4` could
/// otherwise hand out whatever it points at.
fn library_media_file(roots: &RootSet, raw: &str) -> Option<PathBuf> {
    // A colon past the drive names an alternate data stream, never a library file.
    if raw.get(2..).is_some_and(|rest| rest.contains(':')) {
        return None;
    }
    let (_, canonical) = roots.check(raw).ok()?;
    let ext = canonical.extension()?.to_str()?;
    if !is_media_ext(ext) || !canonical.is_file() {
        return None;
    }
    shell_path(&canonical)
}

fn library_media_files(app: &AppHandle, paths: &[String]) -> Result<Vec<PathBuf>, String> {
    if paths.len() > MAX_FILES {
        return Err(format!("Drag up to {MAX_FILES} files at a time"));
    }
    let roots = library_root_set(app);
    let mut seen = HashSet::new();
    let files: Vec<PathBuf> = paths
        .iter()
        .filter_map(|raw| library_media_file(&roots, raw))
        .filter(|file| seen.insert(file.clone()))
        .collect();
    if files.is_empty() {
        return Err("None of those files are in the library anymore".into());
    }
    Ok(files)
}

fn drag_files(app: &AppHandle, webview: &Webview, paths: &[String]) -> Result<Vec<PathBuf>, String> {
    if webview.label() != "main" {
        return Err("file drag-out runs from the main window only".into());
    }
    library_media_files(app, paths)
}

/// Starts a native file drag of library media and settles once it is over. Async here because a
/// GTK drag needs the main loop free while it runs.
#[cfg(target_os = "linux")]
#[tauri::command]
pub async fn start_library_file_drag(app: AppHandle, webview: Webview, paths: Vec<String>) -> Result<(), String> {
    let files = drag_files(&app, &webview, &paths)?;
    linux_drag::run(&app, &webview, files).await
}

/// Starts a native file drag of library media. Blocks until the drop or cancel, like any OLE drag.
#[cfg(not(target_os = "linux"))]
#[tauri::command]
pub fn start_library_file_drag(app: AppHandle, webview: Webview, paths: Vec<String>) -> Result<(), String> {
    let files = drag_files(&app, &webview, &paths)?;
    let window = webview.window();
    #[cfg(windows)]
    let _follower = card_window::CardFollower::start(&app);
    // This runs on the UI thread, where a panic in the drag crate would take the whole app down.
    let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        // No shell drag image: the card window already follows the cursor, and Explorer would draw a second one.
        drag::start_drag(
            &window,
            drag::DragItem::Files(files),
            drag::Image::Raw(Vec::new()),
            |_, _| {},
            // Copy only: a drop target must never be offered a move of the user's library file.
            drag::Options { mode: drag::DragMode::Copy, ..Default::default() },
        )
    }));
    match result {
        Ok(done) => done.map_err(|e| e.to_string()),
        Err(_) => Err("the file drag failed".into()),
    }
}
