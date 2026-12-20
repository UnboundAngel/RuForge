use std::path::{Path, PathBuf};

use tauri::AppHandle;

use crate::library::path_access::allow_path;

fn resolve_existing_path(input: &str) -> Result<PathBuf, String> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err("Path is empty.".into());
    }
    let path = PathBuf::from(trimmed);
    if !path.exists() {
        return Err(format!("Path not found: {trimmed}"));
    }
    path.canonicalize().map_err(|e| format!("Invalid path {trimmed}: {e}"))
}

/// Opens a URL in the default browser, or a local path in the system file manager.
#[tauri::command]
pub async fn open_external_url(app: AppHandle, url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        return open_web_url(trimmed);
    }
    open_in_file_manager(app, trimmed.to_string()).await
}

/// A web link in the default browser. Blocks up to `XDG_OPEN_SETTLE` on Linux.
fn open_web_url(url: &str) -> Result<(), String> {
    open_default(url.as_ref(), || tauri_plugin_opener::open_url(url, None::<&str>))
}

/// For callbacks on the main thread, where waiting on xdg-open would freeze the UI.
#[cfg(ruforge_games)]
pub(crate) fn open_web_url_detached(url: String) {
    #[cfg(target_os = "linux")]
    std::thread::spawn(move || {
        if let Err(e) = open_web_url(&url) {
            log::warn!("[open] {e}");
        }
    });
    #[cfg(not(target_os = "linux"))]
    let _ = open_web_url(&url);
}

/// xdg-open hands off to the desktop's opener and exits within this when the target has no
/// handler; one still running after it is a browser it started in the foreground.
#[cfg(target_os = "linux")]
const XDG_OPEN_SETTLE: std::time::Duration = std::time::Duration::from_secs(1);

/// The opener plugin hands xdg-open RuForge's own environment, which inside an AppImage points
/// the browser or file manager at the AppImage's libraries. Its own process group keeps the exit
/// sweep away from whatever it launches and lets the zombie reaper collect it. The plugin stays
/// as the fallback without xdg-open.
#[cfg(target_os = "linux")]
fn open_default(
    target: &std::ffi::OsStr,
    fallback: impl FnOnce() -> Result<(), tauri_plugin_opener::Error>,
) -> Result<(), String> {
    use crate::no_console::HostEnv;
    use std::os::unix::process::CommandExt;
    use std::process::Stdio;
    let spawned = std::process::Command::new("xdg-open")
        .host_env()
        .arg(target)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .process_group(0)
        .spawn();
    match spawned {
        Ok(child) => xdg_open_result(child, target),
        Err(_) => fallback().map_err(|e| e.to_string()),
    }
}

/// A spawned xdg-open is not an opened link: with no handler for the target it exits non-zero.
#[cfg(target_os = "linux")]
fn xdg_open_result(mut child: std::process::Child, target: &std::ffi::OsStr) -> Result<(), String> {
    let started = std::time::Instant::now();
    while started.elapsed() < XDG_OPEN_SETTLE {
        match child.try_wait() {
            Ok(Some(status)) if status.success() => return Ok(()),
            Ok(Some(status)) => {
                return Err(format!(
                    "No app could open {} (xdg-open {status}). Set a default browser or file manager in your desktop settings.",
                    target.to_string_lossy()
                ))
            }
            Ok(None) => std::thread::sleep(std::time::Duration::from_millis(50)),
            Err(_) => return Ok(()),
        }
    }
    Ok(())
}

#[cfg(not(target_os = "linux"))]
fn open_default(
    _target: &std::ffi::OsStr,
    fallback: impl FnOnce() -> Result<(), tauri_plugin_opener::Error>,
) -> Result<(), String> {
    fallback().map_err(|e| e.to_string())
}

/// Opens a folder in the file manager, or reveals a file inside its parent folder.
#[tauri::command]
pub async fn open_in_file_manager(app: AppHandle, path: String) -> Result<(), String> {
    allow_path(&app, path.trim())?;
    let canonical = resolve_existing_path(&path)?;
    open_local_in_file_manager(&canonical)
}

pub(crate) fn open_local_in_file_manager(path: &Path) -> Result<(), String> {
    if path.is_dir() {
        open_default(path.as_os_str(), || tauri_plugin_opener::open_path(path, None::<&str>))
    } else if path.is_file() {
        let revealed = tauri_plugin_opener::reveal_item_in_dir(path).map_err(|e| e.to_string());
        // On Linux the plugin only asks D-Bus (FileManager1, then the OpenURI portal); without
        // either, open the parent folder through the same host-env xdg-open as folders.
        #[cfg(target_os = "linux")]
        if revealed.is_err() {
            if let Some(parent) = path.parent() {
                return open_default(parent.as_os_str(), || {
                    tauri_plugin_opener::open_path(parent, None::<&str>)
                });
            }
        }
        revealed
    } else {
        Err(format!("Not a file or folder: {}", path.display()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolve_existing_path_rejects_empty() {
        assert!(resolve_existing_path("").is_err());
    }
}
