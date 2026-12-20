//! System Center: read-only facts about this install and PC, plus the recovery actions behind it.
//! Every command answers the main window only; paths stay on this side.

mod drives;
mod pc_info;
mod storage;
mod storage_index;

use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::{AppHandle, Manager, Webview};

use crate::commands::activity_log::{data_dir as activity_dir, query_events};
use crate::commands::settings_file::{write_with_backups, BACKUP_DIR, SETTINGS_FILENAME};
use crate::commands::system::open_local_in_file_manager;

fn main_only(webview: &Webview) -> Result<(), String> {
    if webview.label() == "main" {
        Ok(())
    } else {
        Err("System Center answers the main window only".into())
    }
}

async fn blocking<T: Send + 'static>(f: impl FnOnce() -> T + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemCenterInfo {
    pc: pc_info::PcInfo,
    tauri: &'static str,
    webview: Option<String>,
    launches: usize,
    app_data_writable: bool,
    /// `None` before the first settings save.
    settings_file_ok: Option<bool>,
}

fn can_write(dir: &Path) -> bool {
    let probe = dir.join(".rf-write-probe");
    let ok = std::fs::create_dir_all(dir).is_ok() && std::fs::write(&probe, b"ok").is_ok();
    let _ = std::fs::remove_file(&probe);
    ok
}

fn settings_file_ok(dir: &Path) -> Option<bool> {
    let raw = std::fs::read_to_string(dir.join(SETTINGS_FILENAME)).ok()?;
    Some(serde_json::from_str::<serde_json::Value>(&raw).is_ok_and(|v| v.is_object()))
}

#[tauri::command]
pub async fn system_center_info(app: AppHandle, webview: Webview) -> Result<SystemCenterInfo, String> {
    main_only(&webview)?;
    let data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let activity = activity_dir(&app)?;
    blocking(move || {
        let kinds = ["app_session_start".to_string()];
        SystemCenterInfo {
            pc: pc_info::read(),
            tauri: tauri::VERSION,
            webview: tauri::webview_version().ok(),
            launches: query_events(&activity, i64::MIN, i64::MAX, Some(&kinds)).len(),
            app_data_writable: can_write(&data),
            settings_file_ok: settings_file_ok(&data),
        }
    })
    .await
}

/// The last saved scan, so the Storage tab paints before the rescan finishes. `None` before the first.
#[tauri::command]
pub async fn system_center_storage_cached(app: AppHandle, webview: Webview) -> Result<Option<storage::StorageScan>, String> {
    main_only(&webview)?;
    let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    blocking(move || storage::cached(&local)).await
}

#[tauri::command]
pub async fn system_center_storage(app: AppHandle, webview: Webview) -> Result<storage::StorageScan, String> {
    main_only(&webview)?;
    let path = app.path();
    let err = |e: tauri::Error| e.to_string();
    let dirs = storage::AppDirs {
        roaming: path.app_data_dir().map_err(err)?,
        local: path.app_local_data_dir().map_err(err)?,
        cache: path.app_cache_dir().map_err(err)?,
        logs: path.app_log_dir().map_err(err)?,
    };
    blocking(move || storage::rescan(&dirs)).await
}

#[tauri::command]
pub async fn system_center_drives(app: AppHandle, webview: Webview) -> Result<Vec<drives::Drive>, String> {
    main_only(&webview)?;
    let data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    blocking(move || drives::list(&data)).await
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsBackup {
    /// Days since the Unix epoch, from the file name.
    day: u64,
    bytes: u64,
}

fn backup_day(name: &str) -> Option<u64> {
    name.strip_prefix("settings-day-")?.strip_suffix(".json")?.parse().ok()
}

fn backups_dir(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_data_dir().map_err(|e| e.to_string())?.join(BACKUP_DIR))
}

#[tauri::command]
pub async fn system_center_settings_backups(app: AppHandle, webview: Webview) -> Result<Vec<SettingsBackup>, String> {
    main_only(&webview)?;
    let dir = backups_dir(&app)?;
    blocking(move || {
        let Ok(read) = std::fs::read_dir(&dir) else { return Vec::new() };
        let mut out: Vec<SettingsBackup> = read
            .flatten()
            .filter_map(|e| {
                let day = backup_day(&e.file_name().to_string_lossy())?;
                let bytes = e.metadata().ok().filter(|m| m.is_file())?.len();
                Some(SettingsBackup { day, bytes })
            })
            .collect();
        out.sort_by(|a, b| b.day.cmp(&a.day));
        out
    })
    .await
}

/// Puts a daily backup back as the settings file and returns its text for localStorage.
#[tauri::command]
pub async fn system_center_restore_settings(app: AppHandle, webview: Webview, day: u64) -> Result<String, String> {
    main_only(&webview)?;
    let data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let backup = data.join(BACKUP_DIR).join(format!("settings-day-{day}.json"));
    blocking(move || {
        let text = std::fs::read_to_string(&backup).map_err(|_| "That backup is gone".to_string())?;
        let parsed: serde_json::Value = serde_json::from_str(&text).map_err(|_| "That backup is damaged".to_string())?;
        if !parsed.is_object() {
            return Err("That backup is damaged".to_string());
        }
        write_with_backups(&data, &text)?;
        Ok(text)
    })
    .await?
}

#[tauri::command]
pub async fn system_center_open_folder(app: AppHandle, webview: Webview, which: String) -> Result<(), String> {
    main_only(&webview)?;
    let path = match which.as_str() {
        "data" => app.path().app_data_dir(),
        "logs" => app.path().app_log_dir(),
        _ => return Err(format!("Unknown folder: {which}")),
    }
    .map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&path).map_err(|e| e.to_string())?;
    open_local_in_file_manager(&path)
}

#[cfg(test)]
mod tests {
    use super::backup_day;

    #[test]
    fn reads_backup_days_from_names() {
        assert_eq!(backup_day("settings-day-20800.json"), Some(20800));
        assert_eq!(backup_day("settings-day-x.json"), None);
        assert_eq!(backup_day("settings.json"), None);
    }
}
