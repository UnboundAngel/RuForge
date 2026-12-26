//! Hidden webviews hand memory back.

use tauri::AppHandle;

/// Closes a hidden YouTube webview that is silent and returns the page it was on, so the caller can
/// reopen it there. `None` means it is audible and stays.
#[tauri::command]
pub async fn webview_release_if_silent(
    app: AppHandle,
    label: String,
) -> Result<Option<String>, String> {
    #[cfg(windows)]
    {
        use tauri::Manager;
        if !crate::media_controls::explorer::is_explorer_label(&label) {
            return Err("not a YouTube webview".into());
        }
        let webview = app.get_webview(&label).ok_or("webview not open")?;
        let (tx, rx) = std::sync::mpsc::channel();
        webview
            .with_webview(move |platform| {
                let _ = tx.send(windows_impl::is_audible(&platform.controller()));
            })
            .map_err(|e| e.to_string())?;
        let audible = tauri::async_runtime::spawn_blocking(move || {
            rx.recv_timeout(std::time::Duration::from_secs(2))
        })
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())?;
        if audible {
            return Ok(None);
        }
        let url = webview.url().map_err(|e| e.to_string())?;
        webview.close().map_err(|e| e.to_string())?;
        // Its paused track would otherwise stay in the Windows media flyout.
        crate::media_controls::window_destroyed(&label);
        Ok(Some(url.to_string()))
    }
    #[cfg(not(windows))]
    {
        let _ = (app, label);
        Ok(None)
    }
}
/// While the main window is minimized or in the tray, asks WebView2 to keep its silent webviews
/// small; scripts keep running. Restores them when the window comes back.
#[cfg(windows)]
pub fn set_main_in_background(app: &AppHandle, background: bool) {
    use std::sync::atomic::{AtomicBool, Ordering};
    use tauri::Manager;

    static IN_BACKGROUND: AtomicBool = AtomicBool::new(false);
    if IN_BACKGROUND.swap(background, Ordering::Relaxed) == background {
        return;
    }
    for webview in app.webviews().into_values() {
        if webview.window().label() != "main" {
            continue;
        }
        let result = webview.with_webview(move |platform| {
            let controller = platform.controller();
            let low = background && !windows_impl::is_audible(&controller);
            if let Err(e) = windows_impl::set_low_memory(&controller, low) {
                log::warn!("[webview-memory] target level failed: {e}");
            }
        });
        if let Err(e) = result {
            log::warn!("[webview-memory] with_webview failed: {e}");
        }
    }
}

#[cfg(windows)]
mod windows_impl {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2Controller, ICoreWebView2_19, ICoreWebView2_8,
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
    };
    use windows::core::Interface;

    /// Unreadable counts as audible.
    pub fn is_audible(controller: &ICoreWebView2Controller) -> bool {
        unsafe {
            controller
                .CoreWebView2()
                .and_then(|core| core.cast::<ICoreWebView2_8>())
                .and_then(|core| {
                    let mut playing = Default::default();
                    core.IsDocumentPlayingAudio(&mut playing)?;
                    Ok(playing.as_bool())
                })
                .unwrap_or(true)
        }
    }

    pub fn set_low_memory(
        controller: &ICoreWebView2Controller,
        low: bool,
    ) -> windows::core::Result<()> {
        unsafe {
            controller
                .CoreWebView2()?
                .cast::<ICoreWebView2_19>()?
                .SetMemoryUsageTargetLevel(if low {
                    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
                } else {
                    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
                })
        }
    }
}