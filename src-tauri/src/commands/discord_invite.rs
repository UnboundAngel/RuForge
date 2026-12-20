//! "Join the Discord" opens the desktop app when it is installed, the invite page otherwise.

/// Same code `ruforge.app/discord` redirects to.
const INVITE_CODE: &str = "DNmvj9TU8";

#[cfg(windows)]
fn discord_app_registered() -> bool {
    use windows::core::w;
    use windows::Win32::Foundation::ERROR_SUCCESS;
    use windows::Win32::System::Registry::{RegCloseKey, RegOpenKeyExW, HKEY, HKEY_CLASSES_ROOT, KEY_READ};
    let mut key = HKEY::default();
    // SAFETY: opens a fixed read-only key and closes it again on success.
    unsafe {
        let ok = RegOpenKeyExW(HKEY_CLASSES_ROOT, w!("discord"), None, KEY_READ, &mut key) == ERROR_SUCCESS;
        if ok {
            let _ = RegCloseKey(key);
        }
        ok
    }
}

/// Takes no input, so the frontend cannot steer it to another URI.
#[tauri::command]
pub fn open_discord_invite() -> Result<(), String> {
    #[cfg(windows)]
    if discord_app_registered()
        && tauri_plugin_opener::open_url(format!("discord://-/invite/{INVITE_CODE}"), None::<&str>).is_ok()
    {
        return Ok(());
    }
    tauri_plugin_opener::open_url(format!("https://discord.gg/{INVITE_CODE}"), None::<&str>).map_err(|e| e.to_string())
}
