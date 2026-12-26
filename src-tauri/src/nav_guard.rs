use std::collections::HashSet;
use std::sync::{Mutex, OnceLock};

use serde_json::json;
use tauri::plugin::{Builder, TauriPlugin};
use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Emitter, Manager, Runtime, Url, Webview};

use crate::asset_protocol::app_origin;
use crate::commands::private_mailbox::PrivateMailbox;
use crate::webview_trust::{
    blocked_target_label, is_allowed_app_navigation, is_allowed_glance_navigation, is_allowed_remote_navigation,
    is_app_webview, is_glance_webview, is_remote_webview, remote_surface_name,
};

pub const SECURITY_TRIP_EVENT: &str = "security-trip";
/// Scripts eval'd into a webview die with its document; main re-injects them on this.
pub const REMOTE_PAGE_LOADED_EVENT: &str = "remote-page-loaded";

static REPORTED_TARGETS: Mutex<Option<HashSet<String>>> = Mutex::new(None);

fn first_report(target: &str) -> bool {
    let Ok(mut guard) = REPORTED_TARGETS.lock() else {
        return false;
    };
    guard.get_or_insert_with(HashSet::new).insert(target.to_string())
}

fn report_blocked<R: Runtime>(webview: &Webview<R>, url: &Url) {
    report_target(webview.app_handle(), webview.label(), blocked_target_label(url));
}

fn report_target<R: Runtime>(app: &AppHandle<R>, label: &str, target: String) {
    let surface = remote_surface_name(label);
    log::warn!("[nav-guard] blocked {surface} webview navigation to {target}");
    if !first_report(&target) {
        return;
    }
    let app = app.clone();
    // NavigationStarting runs on the UI thread mid-navigation; emitting from there re-enters WebView2.
    tauri::async_runtime::spawn(async move {
        let payload = json!({ "kind": "navigation", "surface": surface, "target": target });
        if let Some(mailbox) = app.try_state::<PrivateMailbox>() {
            if mailbox.push(SECURITY_TRIP_EVENT, payload).is_ok() {
                let _ = app.emit_to("main", SECURITY_TRIP_EVENT, ());
            }
        }
    });
}

/// The asset protocol pins CORS to this same origin, so a wrong one would already break covers.
fn app_navigation_allowed<R: Runtime>(webview: &Webview<R>, url: &Url) -> bool {
    static APP_ORIGIN: OnceLock<Option<Url>> = OnceLock::new();
    let origin = APP_ORIGIN.get_or_init(|| Url::parse(&app_origin(webview.app_handle())).ok());
    if origin.as_ref().is_some_and(|origin| is_allowed_app_navigation(url, origin)) {
        return true;
    }
    // Not the bell: this is nearly always a stray drop, not a page trying to escape.
    log::warn!("[nav-guard] kept {} on the app, refused {}", webview.label(), blocked_target_label(url));
    false
}

/// Keeps the YouTube webviews on YouTube and Google sign-in. A page that sends its webview to
/// the app origin would get the app's custom commands, so every other top-level navigation is
/// cancelled. Subframes get the same treatment in `windows_impl::guard_frames`. Also injects the
/// decoy API that trips the bell when a page goes looking for it.
pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("nav-guard")
        .js_init_script(include_str!("explorer_decoy.js"))
        .on_navigation(|webview, url| {
            if is_glance_webview(webview.label()) {
                return is_allowed_glance_navigation(url);
            }
            if is_app_webview(webview.label()) {
                return app_navigation_allowed(webview, url);
            }
            if !is_remote_webview(webview.label()) || is_allowed_remote_navigation(url) {
                return true;
            }
            report_blocked(webview, url);
            false
        })
        .on_page_load(|webview, payload| {
            if matches!(payload.event(), PageLoadEvent::Finished) && is_remote_webview(webview.label()) {
                let app = webview.app_handle().clone();
                let label = webview.label().to_string();
                // Same UI-thread re-entrancy hazard as the navigation report above.
                tauri::async_runtime::spawn(async move {
                    let _ = app.emit_to("main", REMOTE_PAGE_LOADED_EVENT, label);
                });
            }
        })
        .on_webview_ready(|webview| {
            // Glance installs its guard itself, before its first page loads.
            if !is_remote_webview(webview.label()) {
                return;
            }
            #[cfg(windows)]
            {
                let webview = webview.clone();
                // Calling with_webview inline here runs on the main thread mid-creation and hangs the app.
                tauri::async_runtime::spawn(async move {
                    let label = webview.label().to_string();
                    let result = webview.with_webview(move |platform| {
                        if let Ok(core) = unsafe { platform.controller().CoreWebView2() } {
                            windows_impl::guard_frames(&core);
                        }
                    });
                    if let Err(e) = result {
                        log::warn!("[nav-guard] frame guard for {label} not installed: {e}");
                    }
                });
            }
            #[cfg(target_os = "linux")]
            {
                let webview = webview.clone();
                // Same reason as on Windows: with_webview inline during creation can hang the app.
                tauri::async_runtime::spawn(async move {
                    let label = webview.label().to_string();
                    let app = webview.app_handle().clone();
                    let guard_label = label.clone();
                    let result = webview.with_webview(move |platform| {
                        linux_impl::guard_policy(&platform.inner(), app, guard_label);
                    });
                    if let Err(e) = result {
                        log::warn!("[nav-guard] policy guard for {label} not installed: {e}");
                    }
                });
            }
            #[cfg(not(any(windows, target_os = "linux")))]
            let _ = webview;
        })
        .build()
}

/// WebKitGTK has no per-frame navigation event. Its `decide-policy` signal fires for every
/// navigation of every frame (and every redirect), and wry routes all of them through the
/// `on_navigation` closure above, which uses the top-level rule. That rule only admits https
/// YouTube and Google hosts and `about:blank`, so it is stricter than the Windows subframe rule
/// (`is_allowed_frame_navigation`): `data:`, `blob:` and third-party frames are refused too.
/// wry connects its handler first and stops the signal, so the handler below sees only what wry
/// did not decide: pop-up requests (never allowed; the Windows webviews have no pop-up path either)
/// and navigations without a readable address, which fail closed.
#[cfg(target_os = "linux")]
mod linux_impl {
    use tauri::{AppHandle, Runtime, Url};
    use webkit2gtk::glib::Cast;
    use webkit2gtk::{
        NavigationPolicyDecision, NavigationPolicyDecisionExt, PolicyDecision, PolicyDecisionExt,
        PolicyDecisionType, URIRequestExt, WebView, WebViewExt,
    };

    use super::report_target;
    use crate::webview_trust::{blocked_target_label, is_allowed_remote_navigation};

    fn navigation_target(decision: &PolicyDecision) -> Option<Url> {
        let nav = decision.dynamic_cast_ref::<NavigationPolicyDecision>()?;
        let uri = nav.navigation_action()?.request()?.uri()?;
        Url::parse(&uri).ok()
    }

    pub fn guard_policy<R: Runtime>(webview: &WebView, app: AppHandle<R>, label: String) {
        webview.connect_decide_policy(move |_, decision, kind| match kind {
            PolicyDecisionType::NewWindowAction => {
                decision.ignore();
                log::warn!("[nav-guard] blocked a pop-up from {label}");
                true
            }
            PolicyDecisionType::NavigationAction => {
                match navigation_target(decision) {
                    Some(url) if is_allowed_remote_navigation(&url) => decision.use_(),
                    Some(url) => {
                        decision.ignore();
                        report_target(&app, &label, blocked_target_label(&url));
                    }
                    None => decision.ignore(),
                }
                true
            }
            _ => false,
        });
    }
}

#[cfg(windows)]
pub mod windows_impl {
    use tauri::Url;
    use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2, ICoreWebView2_18};
    use webview2_com::{LaunchingExternalUriSchemeEventHandler, NavigationStartingEventHandler};
    use windows::core::{Interface, PWSTR};
    use windows::Win32::System::Com::CoTaskMemFree;

    use crate::webview_trust::is_allowed_frame_navigation;

    /// Cancels subframe navigations off public https (the app origin, `ipc`/`asset` hosts, local
    /// addresses, other schemes) and every hand-off to an external app (`steam:`, `ms-settings:`).
    pub fn guard_frames(core: &ICoreWebView2) {
        unsafe {
            let frames = NavigationStartingEventHandler::create(Box::new(|_, args| {
                let Some(args) = args else {
                    return Ok(());
                };
                let mut raw = PWSTR::null();
                args.Uri(&mut raw)?;
                let uri = raw.to_string().unwrap_or_default();
                CoTaskMemFree(Some(raw.0 as *const _));
                if !Url::parse(&uri).is_ok_and(|u| is_allowed_frame_navigation(&u)) {
                    log::warn!("[nav-guard] blocked a subframe navigation");
                    args.SetCancel(true)?;
                }
                Ok(())
            }));
            let mut token = 0i64;
            if let Err(e) = core.add_FrameNavigationStarting(&frames, &mut token) {
                log::warn!("[nav-guard] frame guard failed: {e}");
            }
            let Ok(core18) = core.cast::<ICoreWebView2_18>() else {
                return;
            };
            let external = LaunchingExternalUriSchemeEventHandler::create(Box::new(|_, args| {
                if let Some(args) = args {
                    args.SetCancel(true)?;
                }
                Ok(())
            }));
            let mut token = 0i64;
            let _ = core18.add_LaunchingExternalUriScheme(&external, &mut token);
        }
    }
}
