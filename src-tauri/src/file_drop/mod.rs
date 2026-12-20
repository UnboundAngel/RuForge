//! Real file paths for files dragged in from File Explorer.
//!
//! The main window keeps `dragDropEnabled: false` so HTML5 URL drops keep working, which
//! means Tauri never reports dropped paths. WebView2 still hands the page `File` objects,
//! and `chrome.webview.postMessageWithAdditionalObjects` passes them back to the host as
//! `ICoreWebView2File`, whose `Path()` is the real path. The page posts
//! `rf-file-drop:<id>` with the files, this handler parks the paths under that id, and the
//! page pulls them with `expand_drop`. Paths never ride an event, so the Explorer
//! webview cannot hear them.

pub mod commands;

use std::collections::HashMap;
use std::sync::Mutex;

use tauri::plugin::{Builder, TauriPlugin};
use tauri::Runtime;

#[cfg(windows)]
pub const MESSAGE_PREFIX: &str = "rf-file-drop:";
/// WebKitGTK has no message bridge carrying the page's files, so the host parks the latest drop
/// under this fixed id and the page collects it with `expand_drop`.
#[cfg(target_os = "linux")]
const LINUX_DROP_ID: &str = "linux-drop";
// A drop the page never collects should not pin memory for the session.
const MAX_PENDING: usize = 16;

#[derive(Default)]
pub struct FileDropState(Mutex<HashMap<String, Vec<String>>>);

impl FileDropState {
    fn park(&self, id: String, paths: Vec<String>) {
        let mut map = self.0.lock().unwrap_or_else(|e| e.into_inner());
        if map.len() >= MAX_PENDING {
            map.clear();
        }
        map.insert(id, paths);
    }

    pub fn take(&self, id: &str) -> Option<Vec<String>> {
        self.0.lock().unwrap_or_else(|e| e.into_inner()).remove(id)
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("file-drop")
        .on_webview_ready(|webview| {
            #[cfg(windows)]
            {
                if webview.label() != "main" {
                    return;
                }
                let webview = webview.clone();
                // Same reason as webview_permissions: with_webview inline here hangs creation.
                tauri::async_runtime::spawn(async move {
                    use tauri::Manager;
                    let app = webview.app_handle().clone();
                    if let Err(e) = webview.with_webview(move |platform| {
                        if let Err(e) = windows_impl::install(&platform.controller(), app) {
                            log::warn!("[file-drop] install failed: {e}");
                        }
                    }) {
                        log::warn!("[file-drop] with_webview failed: {e}");
                    }
                });
            }
            #[cfg(target_os = "linux")]
            {
                if webview.label() != "main" {
                    return;
                }
                let webview = webview.clone();
                tauri::async_runtime::spawn(async move {
                    use tauri::Manager;
                    let app = webview.app_handle().clone();
                    if let Err(e) = webview.with_webview(move |platform| {
                        linux_impl::install(&platform.inner(), app);
                    }) {
                        log::warn!("[file-drop] with_webview failed: {e}");
                    }
                });
            }
            #[cfg(not(any(windows, target_os = "linux")))]
            let _ = webview;
        })
        .build()
}

#[cfg(target_os = "linux")]
mod linux_impl;
#[cfg(target_os = "linux")]
mod uri_list;

#[cfg(windows)]
mod windows_impl {
    use tauri::{AppHandle, Manager, Runtime, Url};
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2Controller, ICoreWebView2File, ICoreWebView2WebMessageReceivedEventArgs,
        ICoreWebView2WebMessageReceivedEventArgs2,
    };
    use webview2_com::WebMessageReceivedEventHandler;
    use windows::core::{Interface, PWSTR};
    use windows::Win32::System::Com::CoTaskMemFree;

    use super::{FileDropState, MESSAGE_PREFIX};

    pub fn install<R: Runtime>(
        controller: &ICoreWebView2Controller,
        app: AppHandle<R>,
    ) -> windows::core::Result<()> {
        unsafe {
            let core = controller.CoreWebView2()?;
            let handler = WebMessageReceivedEventHandler::create(Box::new(move |_, args| {
                if let Some(args) = args {
                    if let Some((id, paths)) = read_drop(&args)? {
                        app.state::<FileDropState>().park(id, paths);
                    }
                }
                Ok(())
            }));
            let mut token = 0i64;
            core.add_WebMessageReceived(&handler, &mut token)
        }
    }

    unsafe fn take(raw: PWSTR) -> String {
        let s = raw.to_string().unwrap_or_default();
        if !raw.is_null() {
            CoTaskMemFree(Some(raw.0 as *const _));
        }
        s
    }

    unsafe fn read_drop(
        args: &ICoreWebView2WebMessageReceivedEventArgs,
    ) -> windows::core::Result<Option<(String, Vec<String>)>> {
        let mut raw = PWSTR::null();
        args.Source(&mut raw)?;
        if !is_app_origin(&take(raw)) {
            return Ok(None);
        }
        // Tauri's own IPC messages are JSON; a non-string body is not ours either.
        let mut raw = PWSTR::null();
        if args.TryGetWebMessageAsString(&mut raw).is_err() {
            return Ok(None);
        }
        let message = take(raw);
        let Some(id) = message.strip_prefix(MESSAGE_PREFIX) else {
            return Ok(None);
        };
        let Ok(args2) = args.cast::<ICoreWebView2WebMessageReceivedEventArgs2>() else {
            return Ok(None);
        };
        let objects = args2.AdditionalObjects()?;
        let mut count = 0u32;
        objects.Count(&mut count)?;
        let mut paths = Vec::with_capacity(count as usize);
        for i in 0..count {
            let Ok(file) = objects.GetValueAtIndex(i)?.cast::<ICoreWebView2File>() else {
                continue;
            };
            let mut raw = PWSTR::null();
            if file.Path(&mut raw).is_ok() {
                let path = take(raw);
                if !path.is_empty() {
                    paths.push(path);
                }
            }
        }
        Ok(Some((id.to_string(), paths)))
    }

    fn is_app_origin(uri: &str) -> bool {
        let Ok(url) = Url::parse(uri) else {
            return false;
        };
        let origin = url.origin().ascii_serialization();
        origin == "http://tauri.localhost" || (cfg!(debug_assertions) && origin == "http://localhost:1430")
    }
}
