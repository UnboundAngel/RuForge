use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

const HW_ACCEL_PREF_FILE: &str = "hardware-acceleration.json";

/// wry's Windows defaults, plus native-occlusion off so a fully visible window
/// on a non-foreground monitor is not treated as a background tab. Media keys stay off in
/// app and Explorer webviews: Chromium would show them under "Microsoft Edge WebView2", so
/// `media_controls` owns the Windows media session as RuForge instead. Every webview on the
/// Explorer data folder must use the same set, or WebView2 refuses the second environment.
#[cfg(target_os = "windows")]
const WRY_WIN_DEFAULT_FEATURES: &str =
    "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,CalculateNativeWinOcclusion,HardwareMediaKeyHandling";

/// For webviews that load arbitrary sites: SmartScreen stays on, and so do Chromium's media
/// keys, since no bridge reports those pages to `media_controls`.
#[cfg(target_os = "windows")]
const WRY_WIN_THIRD_PARTY_FEATURES: &str = "--disable-features=msWebOOUI,msPdfOOUI,CalculateNativeWinOcclusion";

#[cfg(target_os = "windows")]
const WIN_VISIBLE_PLAYBACK_ARGS: &str = "--disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-renderer-backgrounding";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HardwareAccelerationDisk {
    #[serde(default = "default_hardware_acceleration_enabled")]
    pub hardware_acceleration: bool,
}

fn default_hardware_acceleration_enabled() -> bool {
    true
}

impl Default for HardwareAccelerationDisk {
    fn default() -> Self {
        Self {
            hardware_acceleration: true,
        }
    }
}

impl HardwareAccelerationDisk {
    pub fn load(identifier: &str) -> Self {
        std::fs::read_to_string(pref_path(identifier))
            .ok()
            .and_then(|json| serde_json::from_str(&json).ok())
            .unwrap_or_default()
    }

    #[cfg(target_os = "windows")]
    fn browser_args(&self, features: &str) -> Option<String> {
        let gpu = if self.hardware_acceleration { "" } else { " --disable-gpu --disable-gpu-compositing" };
        Some(format!("{features} {WIN_VISIBLE_PLAYBACK_ARGS}{gpu}"))
    }

    pub fn webview_additional_browser_args(&self) -> Option<String> {
        #[cfg(target_os = "windows")]
        {
            self.browser_args(WRY_WIN_DEFAULT_FEATURES)
        }
        #[cfg(not(target_os = "windows"))]
        {
            None
        }
    }

    /// Like [`Self::webview_additional_browser_args`], but SmartScreen stays on: the glance
    /// viewer shows any public site, and downloads or phishing pages are what it screens.
    pub fn third_party_browser_args(&self) -> Option<String> {
        #[cfg(target_os = "windows")]
        {
            self.browser_args(WRY_WIN_THIRD_PARTY_FEATURES)
        }
        #[cfg(not(target_os = "windows"))]
        {
            None
        }
    }

    pub fn save_to_app_disk(&self, app: &AppHandle) -> Result<(), String> {
        let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        std::fs::write(
            dir.join(HW_ACCEL_PREF_FILE),
            serde_json::to_string(self).map_err(|e| e.to_string())?,
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }
}

pub fn pref_path(identifier: &str) -> std::path::PathBuf {
    dirs::data_local_dir()
        .unwrap_or_else(std::env::temp_dir)
        .join(identifier)
        .join(HW_ACCEL_PREF_FILE)
}

pub fn apply_hardware_acceleration_prefs_to_context<R>(ctx: &mut tauri::Context<R>)
where
    R: tauri::Runtime,
{
    let prefs = HardwareAccelerationDisk::load(&ctx.config().identifier);
    if let Some(args) = prefs.webview_additional_browser_args() {
        for w in &mut ctx.config_mut().app.windows {
            w.additional_browser_args = Some(args.clone());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn windows_playback_args_disable_occlusion_throttling() {
        let on = HardwareAccelerationDisk {
            hardware_acceleration: true,
        };
        let off = HardwareAccelerationDisk {
            hardware_acceleration: false,
        };
        #[cfg(target_os = "windows")]
        {
            let a = on.webview_additional_browser_args().expect("hw-on args");
            assert!(a.contains("CalculateNativeWinOcclusion"));
            assert!(a.contains("--disable-backgrounding-occluded-windows"));
            assert!(a.contains("--disable-renderer-backgrounding"));
            assert!(!a.contains("--disable-gpu"));
            let b = off.webview_additional_browser_args().expect("hw-off args");
            assert!(b.contains("--disable-gpu"));
            assert!(b.contains("CalculateNativeWinOcclusion"));
            assert!(a.contains("HardwareMediaKeyHandling"));
            let third_party = on.third_party_browser_args().expect("third-party args");
            assert!(!third_party.contains("HardwareMediaKeyHandling"));
        }
        #[cfg(not(target_os = "windows"))]
        {
            assert!(on.webview_additional_browser_args().is_none());
            assert!(off.webview_additional_browser_args().is_none());
        }
    }
}
