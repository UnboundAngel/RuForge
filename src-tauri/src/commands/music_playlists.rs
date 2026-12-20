use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

const PLAYLISTS_FILENAME: &str = "music-playlists.json";
/// A playlist file is text; anything this large is not one and would stall the webview.
const PLAYLIST_TEXT_MAX_BYTES: u64 = 8 * 1024 * 1024;

fn playlists_path(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map_err(|e| e.to_string())
        .map(|d| d.join(PLAYLISTS_FILENAME))
}

/// Temp file then rename, so a crash mid-write never leaves a truncated file behind.
pub(crate) fn write_atomic(path: &Path, contents: &str) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| "Invalid file name".to_string())?;
    let tmp = path.with_file_name(format!("{file_name}.tmp"));
    std::fs::write(&tmp, contents).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, path).map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        e.to_string()
    })
}

fn is_playlist_text_path(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| e.eq_ignore_ascii_case("m3u8") || e.eq_ignore_ascii_case("m3u"))
        .unwrap_or(false)
}

/// Returns `None` when the file does not exist yet (first run, before migration).
#[tauri::command]
pub fn read_music_playlists_file(app: AppHandle) -> Result<Option<String>, String> {
    let path = playlists_path(&app)?;
    if !path.is_file() {
        return Ok(None);
    }
    std::fs::read_to_string(&path).map(Some).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn write_music_playlists_file(app: AppHandle, contents: String) -> Result<(), String> {
    serde_json::from_str::<serde_json::Value>(&contents)
        .map_err(|e| format!("Refusing to write invalid playlists JSON: {e}"))?;
    write_atomic(&playlists_path(&app)?, &contents)
}

/// Reads a user-picked `.m3u8` / `.m3u` for import. Extension-gated so it cannot read arbitrary files.
#[tauri::command]
pub fn read_playlist_text_file(app: AppHandle, path: String) -> Result<String, String> {
    let p = crate::library::path_access::allow_path(&app, &path)?;
    if !is_playlist_text_path(&p) {
        return Err("Only .m3u8 and .m3u files can be imported.".into());
    }
    let meta = std::fs::metadata(&p).map_err(|e| e.to_string())?;
    if meta.len() > PLAYLIST_TEXT_MAX_BYTES {
        return Err("That playlist file is too large.".into());
    }
    let bytes = std::fs::read(&p).map_err(|e| e.to_string())?;
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

/// Writes a user-picked `.m3u8` / `.m3u` for export.
#[tauri::command]
pub fn write_playlist_text_file(app: AppHandle, path: String, contents: String) -> Result<(), String> {
    let p = crate::library::path_access::allow_path(&app, &path)?;
    if !is_playlist_text_path(&p) {
        return Err("Playlists can only be exported as .m3u8 or .m3u.".into());
    }
    write_atomic(&p, &contents)
}

/// A playlist entry may follow its file elsewhere only when the original drive or share is
/// mounted and the file is really gone (a renamed album folder still qualifies). An unplugged
/// drive must keep the old path.
fn path_relocatable(path: &Path) -> bool {
    volume_mounted(path) && !path.exists()
}

#[cfg(windows)]
fn volume_mounted(path: &Path) -> bool {
    let volume = path.ancestors().last().unwrap_or(path);
    path.has_root() && volume.has_root() && volume.is_dir()
}

/// Every Unix path ends at `/`, so the mount it belongs on is what has to be present.
#[cfg(not(windows))]
fn volume_mounted(path: &Path) -> bool {
    path.is_absolute() && crate::commands::mount_points::volume_mounted(path)
}

#[tauri::command]
pub async fn playlist_paths_relocatable(app: AppHandle, paths: Vec<String>) -> Result<Vec<bool>, String> {
    let checked: Vec<Option<PathBuf>> = paths
        .iter()
        .map(|p| crate::library::path_access::allow_path(&app, p).ok())
        .collect();
    tauri::async_runtime::spawn_blocking(move || {
        checked
            .iter()
            .map(|p| p.as_deref().is_some_and(path_relocatable))
            .collect()
    })
    .await
    .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn relocatable_only_when_volume_mounted_and_file_gone() {
        let dir = std::env::temp_dir().join(format!("rf-reloc-{}", std::process::id()));
        let album = dir.join("Album");
        std::fs::create_dir_all(&album).unwrap();
        let track = album.join("01 Intro.mp3");
        std::fs::write(&track, b"x").unwrap();
        assert!(!path_relocatable(&track), "file still there");
        assert!(path_relocatable(&album.join("gone.mp3")));

        std::fs::rename(&album, dir.join("Album (Deluxe)")).unwrap();
        assert!(path_relocatable(&track), "renamed album folder on a mounted drive");

        assert!(!path_relocatable(Path::new("Q:\\RuForgeNoSuchDrive\\A\\01 Intro.mp3")));
        assert!(!path_relocatable(Path::new("\\\\rf-no-such-host\\share\\A\\01 Intro.mp3")));
        assert!(!path_relocatable(Path::new("relative\\01 Intro.mp3")));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[cfg(not(windows))]
    #[test]
    fn unplugged_unix_drive_keeps_its_path() {
        assert!(!path_relocatable(Path::new("/media/rf-no-such-user/RF NO SUCH USB/Album/01 Intro.mp3")));
        assert!(!path_relocatable(Path::new("/run/media/rf-no-such-user/RF NO SUCH USB/01 Intro.mp3")));
        assert!(!path_relocatable(Path::new("/mnt/rf-no-such-disk/Album/01 Intro.mp3")));
        assert!(!path_relocatable(Path::new("relative/01 Intro.mp3")));
    }

    #[test]
    fn playlist_extension_gate() {
        assert!(is_playlist_text_path(Path::new("C:/a/b.m3u8")));
        assert!(is_playlist_text_path(Path::new("/a/b.M3U")));
        assert!(!is_playlist_text_path(Path::new("/a/b.json")));
        assert!(!is_playlist_text_path(Path::new("/a/m3u8")));
    }

    #[test]
    fn atomic_write_replaces_existing() {
        let dir = std::env::temp_dir().join(format!("rf-mpl-{}", std::process::id()));
        let file = dir.join("x.json");
        write_atomic(&file, "{\"a\":1}").unwrap();
        write_atomic(&file, "{\"a\":2}").unwrap();
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "{\"a\":2}");
        assert!(!dir.join("x.json.tmp").exists());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
