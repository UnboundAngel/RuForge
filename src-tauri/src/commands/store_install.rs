//! Microsoft Store (MSIX) installs. The Store updates the package itself, so the in-app updater
//! stands down, and a packaged app's HKCU Run entry is virtualized into the package where Windows
//! never reads it, so launch at startup goes through the manifest's StartupTask instead.

use std::sync::OnceLock;

/// Matches `TaskId` in `src-tauri/msix/AppxManifest.xml`.
#[cfg(windows)]
const STARTUP_TASK_ID: &str = "RuForgeStartup";

pub fn is_packaged() -> bool {
    static PACKAGED: OnceLock<bool> = OnceLock::new();
    *PACKAGED.get_or_init(detect_package)
}

#[cfg(windows)]
fn detect_package() -> bool {
    use windows::Win32::Foundation::APPMODEL_ERROR_NO_PACKAGE;
    use windows::Win32::Storage::Packaging::Appx::GetCurrentPackageFullName;
    let mut len = 0u32;
    // SAFETY: a zero length with no buffer only asks for the size; nothing is written.
    let err = unsafe { GetCurrentPackageFullName(&mut len, None) };
    err != APPMODEL_ERROR_NO_PACKAGE
}

#[cfg(not(windows))]
fn detect_package() -> bool {
    false
}

#[tauri::command]
pub fn is_store_install() -> bool {
    is_packaged()
}

/// Matches the Store ID in Partner Center.
const STORE_PRODUCT_ID: &str = "9MZDVLLHZ6H0";

/// Opens RuForge's page in the Store app; the web page when the Store app will not launch (or off
/// Windows). Takes no input, so the frontend cannot steer it to another URI.
#[tauri::command]
pub fn open_store_page() -> Result<(), String> {
    #[cfg(windows)]
    if tauri_plugin_opener::open_url(
        format!("ms-windows-store://pdp/?productid={STORE_PRODUCT_ID}"),
        None::<&str>,
    )
    .is_ok()
    {
        return Ok(());
    }
    tauri_plugin_opener::open_url(format!("https://apps.microsoft.com/detail/{STORE_PRODUCT_ID}"), None::<&str>)
        .map_err(|e| e.to_string())
}

/// `want` None only reads. Returns whether RuForge starts with Windows afterwards; a user who
/// turned it off in Task Manager stays off, since Windows refuses to re-enable that from code.
#[tauri::command]
pub async fn store_autostart(want: Option<bool>) -> Result<bool, String> {
    if !is_packaged() {
        return Err("not a Microsoft Store install".into());
    }
    tauri::async_runtime::spawn_blocking(move || startup_task(want))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(windows)]
fn startup_task(want: Option<bool>) -> Result<bool, String> {
    use windows::core::HSTRING;
    use windows::ApplicationModel::{StartupTask, StartupTaskState};
    let task = StartupTask::GetAsync(&HSTRING::from(STARTUP_TASK_ID))
        .and_then(|op| op.get())
        .map_err(|e| e.to_string())?;
    let state = match want {
        Some(true) => task.RequestEnableAsync().and_then(|op| op.get()),
        Some(false) => task.Disable().and_then(|()| task.State()),
        None => task.State(),
    }
    .map_err(|e| e.to_string())?;
    Ok(matches!(state, StartupTaskState::Enabled | StartupTaskState::EnabledByPolicy))
}

#[cfg(not(windows))]
fn startup_task(_want: Option<bool>) -> Result<bool, String> {
    Err("not a Microsoft Store install".into())
}
