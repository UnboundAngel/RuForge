//! The guide glance viewer: a locked-down child webview (nav_guard, adblock, no IPC). It runs in
//! its own WebView2 profile so it can carry extensions and forced dark mode without touching the
//! app's own webviews.
//!
//! Panel geometry, overlay holes, and the live setup key are stored per webview label. In-app
//! glance uses [`GLANCE_WEBVIEW_LABEL`] on `main`; the in-game pop-out uses
//! [`GLANCE_POPOUT_PAGE_LABEL`] on the `glance-popout` window.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use tauri::webview::{NewWindowResponse, PageLoadEvent};
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Url, WebviewBuilder, WebviewUrl};

use crate::games::glance_adblock::{ensure_blocklist, glance_dir, installed_ubol, ubol_extensions_dir};
use crate::hardware_acceleration::HardwareAccelerationDisk;
use crate::games::trust::{
    is_allowed_glance_navigation, GLANCE_POPOUT_PAGE_LABEL, GLANCE_WEBVIEW_LABEL,
};

mod geometry;

pub use geometry::{GlanceHoles, GlanceRect};

/// Top-level window that hosts [`GLANCE_POPOUT_PAGE_LABEL`].
pub const GLANCE_POPOUT_WINDOW_LABEL: &str = "glance-popout";

fn glance_host_window(page_label: &str) -> &'static str {
    if page_label == GLANCE_POPOUT_PAGE_LABEL {
        GLANCE_POPOUT_WINDOW_LABEL
    } else {
        "main"
    }
}

/// Empty ping when a page finishes loading; the frontend only waits for it during an open.
pub const GLANCE_LOADED_EVENT: &str = "glance-loaded";

/// Empty ping when Esc is pressed inside the page, which has focus and so swallows the app's own Esc.
pub const GLANCE_ESCAPE_EVENT: &str = "glance-escape";

/// Empty ping on Ctrl+F inside the page; the app's find bar takes focus from it.
pub const GLANCE_FIND_EVENT: &str = "glance-find";

/// The app's own find engine, injected into every glance page so find works and looks the same in both.
const FIND_ENGINE: &str = include_str!("../../../../src/lib/findEngine.js");

/// What the find engine reports back: a 1-based match index and the match count.
#[derive(Clone, Copy, serde::Serialize, serde::Deserialize)]
pub struct FindResult {
    index: u32,
    count: u32,
}

/// The engine only ever returns `{"index":n,"count":n}`; anything longer came from the page.
const MAX_FIND_RESULT: usize = 64;

/// A page gets at most one system-browser tab per this long, so it cannot flood the browser.
const POPUP_GAP: Duration = Duration::from_secs(1);

/// Where each glance page is shown (keyed by webview label).
fn panel_map() -> &'static Mutex<HashMap<String, GlanceRect>> {
    static PANEL: OnceLock<Mutex<HashMap<String, GlanceRect>>> = OnceLock::new();
    PANEL.get_or_init(|| Mutex::new(HashMap::new()))
}

/// App overlays cut out of each glance page (keyed by webview label).
fn hole_map() -> &'static Mutex<HashMap<String, Vec<GlanceRect>>> {
    static HOLES: OnceLock<Mutex<HashMap<String, Vec<GlanceRect>>>> = OnceLock::new();
    HOLES.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Parked here while loading or closed, so a show never flashes the previous page.
const OFFSCREEN: f64 = -20000.0;

/// Darkens pages that have no dark theme of their own; pages that do get it via `prefers-color-scheme`.
const FORCE_DARK_ARG: &str = "--enable-features=WebContentsForceDark";

const FALLBACK_ACCENT: &str = "#9ad4b2";

/// Serializes creation per label, and remembers what each live webview was built with.
fn setup_keys() -> &'static tokio::sync::Mutex<HashMap<String, String>> {
    static STATE: OnceLock<tokio::sync::Mutex<HashMap<String, String>>> = OnceLock::new();
    STATE.get_or_init(|| tokio::sync::Mutex::new(HashMap::new()))
}

fn last_popups() -> &'static Mutex<HashMap<String, Instant>> {
    static LAST_POPUP: OnceLock<Mutex<HashMap<String, Instant>>> = OnceLock::new();
    LAST_POPUP.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Whether the newest popup request for a label came from a click or key press. Set by the native
/// NewWindowRequested handler, which runs before Tauri's deferred `on_new_window` callback.
fn popup_gestures() -> &'static Mutex<HashMap<String, bool>> {
    static POPUP_USER_INITIATED: OnceLock<Mutex<HashMap<String, bool>>> = OnceLock::new();
    POPUP_USER_INITIATED.get_or_init(|| Mutex::new(HashMap::new()))
}

fn clear_slot(label: &str) {
    if let Ok(mut slot) = panel_map().lock() {
        slot.remove(label);
    }
    if let Ok(mut slot) = hole_map().lock() {
        slot.remove(label);
    }
    if let Ok(mut slot) = last_popups().lock() {
        slot.remove(label);
    }
    if let Ok(mut slot) = popup_gestures().lock() {
        slot.remove(label);
    }
}

/// Popups reach the system browser only from a placed panel, from a user gesture, and at most
/// one per `POPUP_GAP`.
fn popup_allowed(label: &str) -> bool {
    let placed = panel_map().lock().map(|p| p.contains_key(label)).unwrap_or(false);
    let gesture = if cfg!(windows) {
        popup_gestures()
            .lock()
            .map(|mut m| m.remove(label).unwrap_or(false))
            .unwrap_or(false)
    } else {
        true
    };
    if !placed || !gesture {
        return false;
    }
    let Ok(mut last) = last_popups().lock() else {
        return false;
    };
    let now = Instant::now();
    if last.get(label).is_some_and(|t| now.duration_since(*t) < POPUP_GAP) {
        return false;
    }
    last.insert(label.to_string(), now);
    true
}

fn glance_url(raw: &str) -> Result<Url, String> {
    let url = Url::parse(raw).map_err(|_| "invalid".to_string())?;
    if url.scheme() != "https" || !is_allowed_glance_navigation(&url) {
        return Err("invalid".into());
    }
    Ok(url)
}

/// The accent lands inside an injected script, so only plain CSS color syntax gets through.
fn safe_accent(raw: &str) -> String {
    let a = raw.trim();
    let ok = !a.is_empty()
        && a.len() <= 64
        && a.bytes().all(|b| b.is_ascii_alphanumeric() || b" #(),.%".contains(&b));
    if ok { a.to_string() } else { FALLBACK_ACCENT.to_string() }
}

/// RuForge's scrollbar: a slim accent pill on a clear track. `scrollbar-color` would switch
/// Chromium back to its standard bars, so pages that set it are reset to auto. Selection, caret and
/// form controls take the accent only where the page has not picked its own.
fn style_script(accent: &str) -> String {
    let css = format!(
        ":root{{accent-color:{accent};caret-color:{accent}}}\
         ::selection{{background:color-mix(in srgb,{accent} 40%,transparent)}}\
         *{{scrollbar-color:auto!important}}\
         ::-webkit-scrollbar{{width:11px;height:11px;background:transparent}}\
         ::-webkit-scrollbar-track,::-webkit-scrollbar-corner{{background:transparent}}\
         ::-webkit-scrollbar-button{{display:none}}\
         ::-webkit-scrollbar-thumb{{border:3px solid transparent;border-radius:999px;background:color-mix(in srgb,{accent} 34%,transparent) padding-box}}\
         ::-webkit-scrollbar-thumb:hover,::-webkit-scrollbar-thumb:active{{background-color:color-mix(in srgb,{accent} 60%,transparent)}}\
         ::highlight(rf-find){{background-color:color-mix(in srgb,{accent} 30%,transparent)}}\
         ::highlight(rf-find-active){{background-color:{accent};color:#0c0c0c}}"
    );
    let css = serde_json::to_string(&css).unwrap_or_else(|_| "\"\"".into());
    format!(
        "(function(){{try{{var css={css};var add=function(){{if(document.getElementById('rf-glance-style'))return;\
         var s=document.createElement('style');s.id='rf-glance-style';s.textContent=css;document.documentElement.appendChild(s);}};\
         if(document.documentElement)add();else new MutationObserver(function(m,o){{if(document.documentElement){{o.disconnect();add();}}}})\
         .observe(document,{{childList:true}});}}catch(e){{}}}})();\n{FIND_ENGINE}"
    )
}

struct Setup {
    key: String,
    data_dir: PathBuf,
    extensions: Option<PathBuf>,
}

fn setup(app: &AppHandle, accent: &str) -> Result<Setup, String> {
    let ubol = installed_ubol(app);
    let profile = match &ubol {
        Some(v) => format!("ubol-{v}"),
        None => "plain".to_string(),
    };
    let extensions = match &ubol {
        Some(v) => Some(ubol_extensions_dir(app, v)?),
        None => None,
    };
    Ok(Setup {
        key: format!("{profile}|{accent}"),
        data_dir: glance_dir(app)?.join("profiles").join(profile),
        extensions,
    })
}

async fn close_and_wait(app: &AppHandle, label: &str) {
    let Some(webview) = app.get_webview(label) else {
        return;
    };
    let _ = webview.close();
    for _ in 0..50 {
        if app.get_webview(label).is_none() {
            return;
        }
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
}

/// Drops live glance webviews so the next open is built fresh (after an ad blocker change).
pub async fn retire(app: &AppHandle) {
    let mut state = setup_keys().lock().await;
    let mut labels: Vec<String> = state.keys().cloned().collect();
    for known in [GLANCE_WEBVIEW_LABEL, GLANCE_POPOUT_PAGE_LABEL] {
        if !labels.iter().any(|l| l == known) {
            labels.push(known.to_string());
        }
    }
    for label in &labels {
        close_and_wait(app, label).await;
        clear_slot(label);
    }
    state.clear();
}

async fn open_labeled(
    app: &AppHandle,
    label: &str,
    parent_window: &str,
    url: String,
    width: f64,
    height: f64,
    accent: String,
) -> Result<(), String> {
    let url = glance_url(&url)?;
    let size = LogicalSize::new(width.max(1.0), height.max(1.0));
    let accent = safe_accent(&accent);
    let setup = setup(app, &accent)?;
    let mut state = setup_keys().lock().await;
    if let Some(webview) = app.get_webview(label) {
        if state.get(label).map(String::as_str) == Some(setup.key.as_str()) {
            webview.set_size(size).map_err(|e| e.to_string())?;
            return webview.navigate(url).map_err(|e| e.to_string());
        }
        close_and_wait(app, label).await;
    }
    state.remove(label);
    clear_slot(label);

    let blocking = setup.extensions.is_none();
    if blocking {
        ensure_blocklist(app);
    }
    let window = app
        .get_window(parent_window)
        .ok_or_else(|| format!("{parent_window} window not found"))?;
    let prefs = HardwareAccelerationDisk::load(&app.config().identifier);
    let args = match prefs.third_party_browser_args() {
        Some(base) => format!("{base} {FORCE_DARK_ARG}"),
        None => FORCE_DARK_ARG.to_string(),
    };
    let loaded = app.clone();
    let popup_label = label.to_string();
    let host = glance_host_window(label).to_string();
    let blank = Url::parse("about:blank").map_err(|e| e.to_string())?;
    // Starts blank: the frame guard has to be in place before the first real page can build frames.
    let mut builder = WebviewBuilder::new(label, WebviewUrl::External(blank))
        .focused(false)
        .data_directory(setup.data_dir.clone())
        .additional_browser_args(&args)
        .initialization_script(style_script(&accent))
        .on_page_load(move |_, payload| {
            if payload.event() == PageLoadEvent::Finished && payload.url().scheme() == "https" {
                let _ = loaded.emit_to(host.as_str(), GLANCE_LOADED_EVENT, ());
            }
        })
        .on_new_window(move |url, _| {
            if url.scheme() == "https" && is_allowed_glance_navigation(&url) && popup_allowed(&popup_label) {
                crate::commands::system::open_web_url_detached(url.to_string());
            }
            NewWindowResponse::Deny
        })
        .on_download(|_, _| false);
    if let Some(dir) = &setup.extensions {
        builder = builder.browser_extensions_enabled(true).extensions_path(dir);
    }
    let webview = window
        .add_child(builder, LogicalPosition::new(OFFSCREEN, OFFSCREEN), size)
        .map_err(|e| {
            log::warn!("[glance] could not create the glance webview: {e}");
            e.to_string()
        })?;
    state.insert(label.to_string(), setup.key);
    #[cfg(windows)]
    windows_impl::prepare(app, &webview, blocking);
    #[cfg(not(windows))]
    let _ = blocking;
    webview.navigate(url).map_err(|e| e.to_string())
}

/// Starts loading `url` off screen at the size it will be shown at. Errors: `invalid`.
#[tauri::command]
pub async fn glance_open(app: AppHandle, url: String, width: f64, height: f64, accent: String) -> Result<(), String> {
    open_labeled(&app, GLANCE_WEBVIEW_LABEL, "main", url, width, height, accent).await
}

/// Same locked-down page as in-app glance, parented to the pop-out window.
#[tauri::command]
pub async fn glance_popout_page_open(
    app: AppHandle,
    url: String,
    width: f64,
    height: f64,
    accent: String,
) -> Result<(), String> {
    open_labeled(
        &app,
        GLANCE_POPOUT_PAGE_LABEL,
        GLANCE_POPOUT_WINDOW_LABEL,
        url,
        width,
        height,
        accent,
    )
    .await
}

async fn place_labeled(
    app: &AppHandle,
    label: &str,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    radius: f64,
) -> Result<(), String> {
    let Some(webview) = app.get_webview(label) else {
        return Err("missing".into());
    };
    let mut panel = GlanceRect { x, y, width, height, radius }.checked().ok_or_else(|| "invalid".to_string())?;
    panel.width = panel.width.max(1.0);
    panel.height = panel.height.max(1.0);
    webview.set_position(LogicalPosition::new(panel.x, panel.y)).map_err(|e| e.to_string())?;
    webview.set_size(LogicalSize::new(panel.width, panel.height)).map_err(|e| e.to_string())?;
    if let Ok(mut slot) = panel_map().lock() {
        slot.insert(label.to_string(), panel);
    }
    apply_region(&webview);
    webview.show().map_err(|e| e.to_string())
}

/// Moves the loaded page into the glance panel, corners rounded to match it.
#[tauri::command]
pub async fn glance_place(app: AppHandle, x: f64, y: f64, width: f64, height: f64, radius: f64) -> Result<(), String> {
    place_labeled(&app, GLANCE_WEBVIEW_LABEL, x, y, width, height, radius).await
}

#[tauri::command]
pub async fn glance_popout_page_place(
    app: AppHandle,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    radius: f64,
) -> Result<(), String> {
    place_labeled(&app, GLANCE_POPOUT_PAGE_LABEL, x, y, width, height, radius).await
}

/// Cuts the given app overlays (tooltips, menus, the island) out of the page so they show above it.
#[tauri::command]
pub async fn glance_holes(app: AppHandle, holes: GlanceHoles) -> Result<(), String> {
    let label = GLANCE_WEBVIEW_LABEL;
    if let Ok(mut slot) = hole_map().lock() {
        slot.insert(
            label.to_string(),
            holes.0.into_iter().filter_map(GlanceRect::checked).collect(),
        );
    }
    if let Some(webview) = app.get_webview(label) {
        apply_region(&webview);
    }
    Ok(())
}

#[tauri::command]
pub async fn glance_reload(app: AppHandle) -> Result<(), String> {
    let Some(webview) = app.get_webview(GLANCE_WEBVIEW_LABEL) else {
        return Err("missing".into());
    };
    webview.reload().map_err(|e| e.to_string())
}

/// Runs the injected find engine: `step` 0 searches, 1 and -1 move to the next or previous match.
/// `None` when the page has no engine (it navigated mid-call, or is not a web page).
#[tauri::command]
pub async fn glance_find(app: AppHandle, term: String, step: i32) -> Result<Option<FindResult>, String> {
    let Some(webview) = app.get_webview(GLANCE_WEBVIEW_LABEL) else {
        return Err("missing".into());
    };
    let term: String = term.chars().take(500).collect();
    let term = serde_json::to_string(&term).map_err(|e| e.to_string())?;
    let step = step.signum();
    let raw = run_script(&webview, format!("window.__rfFind?window.__rfFind.run({term},{step}):null")).await?;
    if raw.len() > MAX_FIND_RESULT {
        return Ok(None);
    }
    Ok(serde_json::from_str::<Option<FindResult>>(&raw).ok().flatten())
}

/// Clears the highlights and hands keyboard focus back to the page.
#[tauri::command]
pub async fn glance_find_stop(app: AppHandle) -> Result<(), String> {
    let Some(webview) = app.get_webview(GLANCE_WEBVIEW_LABEL) else {
        return Ok(());
    };
    let _ = run_script(&webview, "window.__rfFind&&window.__rfFind.clear()".into()).await;
    webview.set_focus().map_err(|e| e.to_string())
}

/// The script's JSON result.
async fn run_script(webview: &tauri::Webview, script: String) -> Result<String, String> {
    #[cfg(windows)]
    {
        let rx = windows_impl::execute(webview, script)?;
        match tokio::time::timeout(Duration::from_secs(3), rx).await {
            Ok(Ok(raw)) => Ok(raw),
            _ => Err("timeout".into()),
        }
    }
    #[cfg(not(windows))]
    {
        let _ = (webview, script);
        Err("unsupported".into())
    }
}

fn apply_region(webview: &tauri::Webview) {
    let label = webview.label();
    let Some(panel) = panel_map().lock().ok().and_then(|p| p.get(label).copied()) else {
        return;
    };
    let hole_list = hole_map()
        .lock()
        .map(|h| h.get(label).cloned().unwrap_or_default())
        .unwrap_or_default();
    #[cfg(windows)]
    windows_impl::set_region(webview, panel, &hole_list);
    #[cfg(not(windows))]
    let _ = (webview, panel, hole_list);
}

async fn close_labeled(app: &AppHandle, label: &str) -> Result<(), String> {
    clear_slot(label);
    let Some(webview) = app.get_webview(label) else {
        return Ok(());
    };
    webview.hide().map_err(|e| e.to_string())?;
    webview.set_position(LogicalPosition::new(OFFSCREEN, OFFSCREEN)).map_err(|e| e.to_string())?;
    let blank = Url::parse("about:blank").map_err(|e| e.to_string())?;
    webview.navigate(blank).map_err(|e| e.to_string())
}

/// Hides the page and unloads it so nothing keeps playing behind the app.
#[tauri::command]
pub async fn glance_close(app: AppHandle) -> Result<(), String> {
    close_labeled(&app, GLANCE_WEBVIEW_LABEL).await
}

#[tauri::command]
pub async fn glance_popout_page_close(app: AppHandle) -> Result<(), String> {
    close_labeled(&app, GLANCE_POPOUT_PAGE_LABEL).await
}

#[cfg(windows)]
mod windows_impl {
    use tauri::{AppHandle, Emitter, Manager, Url};
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2Settings3, ICoreWebView2_13, COREWEBVIEW2_KEY_EVENT_KIND, COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN,
        COREWEBVIEW2_KEY_EVENT_KIND_SYSTEM_KEY_DOWN, COREWEBVIEW2_PREFERRED_COLOR_SCHEME_DARK,
        COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL,
    };
    use webview2_com::{
        AcceleratorKeyPressedEventHandler, ExecuteScriptCompletedHandler, NewWindowRequestedEventHandler,
        WebResourceRequestedEventHandler,
    };
    use windows::core::{Interface, BOOL, HSTRING, PWSTR, w};
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Gdi::{CombineRgn, CreateRoundRectRgn, DeleteObject, SetWindowRgn, RGN_DIFF};
    use windows::Win32::System::Com::{CoTaskMemFree, IStream};
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        GetKeyState, VK_CONTROL, VK_ESCAPE, VK_F, VK_F5, VK_LEFT, VK_MENU, VK_R, VK_RIGHT,
    };

    use super::{
        glance_host_window, popup_gestures, GlanceRect, GLANCE_ESCAPE_EVENT, GLANCE_FIND_EVENT,
        GLANCE_WEBVIEW_LABEL,
    };
    use crate::games::glance_adblock::is_blocked;
    use crate::nav_guard::windows_impl::guard_frames;

    fn held(key: u16) -> bool {
        unsafe { GetKeyState(key as i32) < 0 }
    }

    /// Dark color scheme for every page, browser keys (reload, back, forward, Esc to close), plus
    /// the built-in ad server block when uBlock is not installed.
    pub fn prepare(app: &AppHandle, webview: &tauri::Webview, blocking: bool) {
        let app = app.clone();
        let label = webview.label().to_string();
        let _ = webview.with_webview(move |platform| unsafe {
            let controller = platform.controller();
            let Ok(core) = controller.CoreWebView2() else {
                return;
            };
            guard_frames(&core);
            let gesture_label = label.clone();
            let popups = NewWindowRequestedEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else {
                    return Ok(());
                };
                let mut user = BOOL::default();
                args.IsUserInitiated(&mut user)?;
                if let Ok(mut slot) = popup_gestures().lock() {
                    slot.insert(gesture_label.clone(), user.as_bool());
                }
                Ok(())
            }));
            let mut popups_token = 0i64;
            let _ = core.add_NewWindowRequested(&popups, &mut popups_token);
            if let Ok(profile) = core.cast::<ICoreWebView2_13>().and_then(|c| c.Profile()) {
                let _ = profile.SetPreferredColorScheme(COREWEBVIEW2_PREFERRED_COLOR_SCHEME_DARK);
            }
            // Chromium's own shortcuts would open its native find popup over the app's find bar;
            // the handler below provides the ones glance keeps.
            if let Ok(settings) = core.Settings().and_then(|s| s.cast::<ICoreWebView2Settings3>()) {
                let _ = settings.SetAreBrowserAcceleratorKeysEnabled(false);
            }
            let keys_core = core.clone();
            let page_label = label.clone();
            let host = glance_host_window(&label).to_string();
            let keys = AcceleratorKeyPressedEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else {
                    return Ok(());
                };
                let mut kind = COREWEBVIEW2_KEY_EVENT_KIND::default();
                args.KeyEventKind(&mut kind)?;
                if kind != COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN && kind != COREWEBVIEW2_KEY_EVENT_KIND_SYSTEM_KEY_DOWN {
                    return Ok(());
                }
                let mut vk = 0u32;
                args.VirtualKey(&mut vk)?;
                let vk = vk as u16;
                let alt = held(VK_MENU.0);
                if vk == VK_ESCAPE.0 {
                    let _ = app.emit_to(host.as_str(), GLANCE_ESCAPE_EVENT, ());
                } else if vk == VK_F.0 && held(VK_CONTROL.0) && page_label == GLANCE_WEBVIEW_LABEL {
                    args.SetHandled(true)?;
                    if let Some(main) = app.get_webview("main") {
                        let _ = main.set_focus();
                    }
                    let _ = app.emit_to("main", GLANCE_FIND_EVENT, ());
                } else if vk == VK_F5.0 || (vk == VK_R.0 && held(VK_CONTROL.0)) {
                    args.SetHandled(true)?;
                    keys_core.Reload()?;
                } else if alt && vk == VK_LEFT.0 {
                    args.SetHandled(true)?;
                    keys_core.GoBack()?;
                } else if alt && vk == VK_RIGHT.0 {
                    args.SetHandled(true)?;
                    keys_core.GoForward()?;
                }
                Ok(())
            }));
            let mut keys_token = 0i64;
            let _ = controller.add_AcceleratorKeyPressed(&keys, &mut keys_token);
            if !blocking {
                return;
            }
            let env = platform.environment();
            if core.AddWebResourceRequestedFilter(w!("*"), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL).is_err() {
                return;
            }
            let handler = WebResourceRequestedEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else {
                    return Ok(());
                };
                let mut raw = PWSTR::null();
                args.Request()?.Uri(&mut raw)?;
                let uri = raw.to_string().unwrap_or_default();
                CoTaskMemFree(Some(raw.0 as *const _));
                let host = Url::parse(&uri).ok().and_then(|u| u.host_str().map(str::to_owned));
                if host.is_some_and(|h| is_blocked(&h)) {
                    let response = env.CreateWebResourceResponse(None::<&IStream>, 403, w!("Blocked"), w!(""))?;
                    args.SetResponse(&response)?;
                }
                Ok(())
            }));
            let mut token = 0i64;
            let _ = core.add_WebResourceRequested(&handler, &mut token);
        });
    }

    /// Runs `script` in the page; the receiver gets its result as JSON.
    pub fn execute(webview: &tauri::Webview, script: String) -> Result<tokio::sync::oneshot::Receiver<String>, String> {
        let (tx, rx) = tokio::sync::oneshot::channel();
        webview
            .with_webview(move |platform| unsafe {
                let Ok(core) = platform.controller().CoreWebView2() else {
                    return;
                };
                let done = ExecuteScriptCompletedHandler::create(Box::new(move |_, result| {
                    let _ = tx.send(result);
                    Ok(())
                }));
                let _ = core.ExecuteScript(&HSTRING::from(script.as_str()), &done);
            })
            .map_err(|e| e.to_string())?;
        Ok(rx)
    }

    /// WebView2 cannot round itself, so the wry container window gets a rounded region instead.
    /// The page paints above every DOM element, so app overlays over it are cut out of the region
    /// and the app shows through.
    pub fn set_region(webview: &tauri::Webview, panel: GlanceRect, holes: &[GlanceRect]) {
        let window = webview.window();
        let Ok(scale) = window.scale_factor() else {
            return;
        };
        let main = window.hwnd().map(|h| h.0 as usize).unwrap_or(0);
        let px = |v: f64| (v * scale).round() as i32;
        let w = px(panel.width);
        let h = px(panel.height);
        let d = px(panel.radius * 2.0);
        let cuts: Vec<(i32, i32, i32, i32, i32)> = holes
            .iter()
            .map(|r| {
                let left = px(r.x - panel.x);
                let top = px(r.y - panel.y);
                let right = left.saturating_add(px(r.width)).saturating_add(1);
                let bottom = top.saturating_add(px(r.height)).saturating_add(1);
                (left, top, right, bottom, px(r.radius * 2.0))
            })
            .collect();
        let _ = webview.with_webview(move |platform| unsafe {
            let mut hwnd = HWND::default();
            if platform.controller().ParentWindow(&mut hwnd).is_err() || hwnd.is_invalid() {
                return;
            }
            // Clipping the main window instead would cut the whole app to this rectangle.
            if hwnd.0 as usize == main {
                return;
            }
            let region = CreateRoundRectRgn(0, 0, w.saturating_add(1), h.saturating_add(1), d, d);
            for (l, t, r, b, cd) in &cuts {
                let cut = CreateRoundRectRgn(*l, *t, *r, *b, *cd, *cd);
                CombineRgn(Some(region), Some(region), Some(cut), RGN_DIFF);
                let _ = DeleteObject(cut.into());
            }
            // On success the system owns the region; on failure it is still ours to free.
            if SetWindowRgn(hwnd, Some(region), true) == 0 {
                let _ = DeleteObject(region.into());
            }
        });
    }
}
