use std::path::PathBuf;

#[cfg(not(target_os = "linux"))]
use drag::{DragItem, Image, Options};
use tauri::AppHandle;

use super::names::{capture_file, BOTH};

/// Native file drag of captures to other apps. Windows only; Linux keeps a clean error.
pub fn start(app: &AppHandle, dir: &std::path::Path, names: &[String]) -> Result<(), String> {
    if names.is_empty() {
        return Err("no files to drag".to_string());
    }
    let mut files: Vec<PathBuf> = Vec::new();
    for name in names {
        let file = capture_file(dir, name, BOTH)?;
        if file.is_file() {
            files.push(file);
        }
    }
    if files.is_empty() {
        return Err("no valid capture files".to_string());
    }

    #[cfg(target_os = "linux")]
    {
        let _ = (app, files);
        Err("file drag-out is not wired on linux".to_string())
    }

    #[cfg(not(target_os = "linux"))]
    {
        // A clip cannot be the drag picture, so a clips-only drag shows the app icon.
        let icon = match files.iter().find(|f| f.extension().is_some_and(|e| e.eq_ignore_ascii_case("png"))) {
            Some(png) => Image::File(png.clone()),
            None => Image::Raw(include_bytes!("../../../icons/64x64.png").to_vec()),
        };
        let window = super::resolve_main_window(app)?;

        drag::start_drag(&window, DragItem::Files(files), icon, |_result, _pos| {}, Options::default())
            .map_err(|e| e.to_string())?;
        Ok(())
    }
}
