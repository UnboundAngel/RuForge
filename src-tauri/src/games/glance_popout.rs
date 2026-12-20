//! Top-level always-on-top window for the in-game pinned glance. Chrome lives in the app webview;
//! the locked-down page is a child webview from `glance.rs`.

use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{
    AppHandle, Emitter, EventTarget, Manager, PhysicalPosition, PhysicalSize, WindowEvent,
};

use crate::games::glance::{glance_popout_page_close, GLANCE_POPOUT_WINDOW_LABEL};
use crate::app_window::{build_app_window, overlay_window_builder};
use crate::window_classname::OBS_COMPAT_WINDOW_CLASSNAME;

static CREATE_LOCK: Mutex<()> = Mutex::new(());
static SESSION: Mutex<Option<GlancePopoutSession>> = Mutex::new(None);
static ACTIVE: AtomicBool = AtomicBool::new(false);
static GHOSTED: AtomicBool = AtomicBool::new(false);
static PREV_HWND: AtomicUsize = AtomicUsize::new(0);

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GlancePopoutSession {
    pub game_id: String,
    pub game_name: String,
    pub url: String,
    pub name: String,
    pub accent: String,
    pub opacity: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GlancePopoutOpenArgs {
    pub game_id: String,
    pub game_name: String,
    pub url: String,
    pub name: String,
    pub accent: String,
    pub opacity: f64,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

fn validate_session(s: &GlancePopoutSession) -> Result<(), String> {
    if s.game_id.trim().is_empty() {
        return Err("invalid".into());
    }
    // Empty url = no-pin empty state (strip + message, no page webview).
    if !s.url.trim().is_empty() {
        if s.name.trim().is_empty() || !s.url.starts_with("https://") {
            return Err("invalid".into());
        }
    }
    if !(s.opacity.is_finite() && (0.0..=1.0).contains(&s.opacity)) {
        return Err("invalid opacity".into());
    }
    Ok(())
}

fn apply_opacity(window: &tauri::WebviewWindow, opacity: f64) -> Result<(), String> {
    let clamped = opacity.clamp(0.4, 1.0);
    #[cfg(windows)]
    {
        use windows::Win32::Foundation::COLORREF;
        use windows::Win32::UI::WindowsAndMessaging::{
            GetWindowLongPtrW, SetLayeredWindowAttributes, SetWindowLongPtrW, GWL_EXSTYLE, LWA_ALPHA,
            WS_EX_LAYERED,
        };
        let hwnd = window.hwnd().map_err(|e| e.to_string())?;
        let alpha = (clamped * 255.0).round() as u8;
        unsafe {
            let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex | WS_EX_LAYERED.0 as isize);
            SetLayeredWindowAttributes(hwnd, COLORREF(0), alpha, LWA_ALPHA).map_err(|e| e.to_string())?;
        }
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = (window, clamped);
        Err("unsupported".into())
    }
}

fn place_window(window: &tauri::WebviewWindow, x: i32, y: i32, width: u32, height: u32) -> Result<(), String> {
    let width = width.max(200);
    let height = height.max(200);
    window
        .set_position(PhysicalPosition::new(x, y))
        .map_err(|e| e.to_string())?;
    window
        .set_size(PhysicalSize::new(width, height))
        .map_err(|e| e.to_string())?;
    window
        .set_position(PhysicalPosition::new(x, y))
        .map_err(|e| e.to_string())?;
    Ok(())
}

async fn teardown_page(app: &AppHandle) {
    let _ = glance_popout_page_close(app.clone()).await;
}

fn clear_session() {
    ACTIVE.store(false, Ordering::SeqCst);
    GHOSTED.store(false, Ordering::SeqCst);
    if let Ok(mut slot) = SESSION.lock() {
        *slot = None;
    }
}

fn remember_foreground_hwnd() {
    #[cfg(windows)]
    {
        use windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow;
        let fg = unsafe { GetForegroundWindow() };
        PREV_HWND.store(fg.0 as usize, Ordering::SeqCst);
    }
}

/// Hand focus back only while this pop-out still owns the foreground. If the user already
/// moved to another app, SetForegroundWindow would steal focus.
fn restore_previous_focus(app: &AppHandle) {
    #[cfg(windows)]
    {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::WindowsAndMessaging::{
            GetForegroundWindow, IsWindow, SetForegroundWindow,
        };
        let raw = PREV_HWND.swap(0, Ordering::SeqCst);
        if raw == 0 {
            return;
        }
        let Some(window) = app.get_webview_window(GLANCE_POPOUT_WINDOW_LABEL) else {
            return;
        };
        let Ok(our) = window.hwnd() else {
            return;
        };
        let fg = unsafe { GetForegroundWindow() };
        if fg != our {
            return;
        }
        let hwnd = HWND(raw as *mut _);
        if unsafe { IsWindow(Some(hwnd)).as_bool() } {
            let _ = unsafe { SetForegroundWindow(hwnd) };
        }
    }
    #[cfg(not(windows))]
    {
        let _ = app;
        PREV_HWND.store(0, Ordering::SeqCst);
    }
}

pub fn destroy_glance_popout(app: &AppHandle) {
    ACTIVE.store(false, Ordering::SeqCst);
    GHOSTED.store(false, Ordering::SeqCst);
    if let Ok(mut slot) = SESSION.lock() {
        *slot = None;
    }
    if let Some(window) = app.get_webview_window(GLANCE_POPOUT_WINDOW_LABEL) {
        // Restore while we still own FG; hide/close would hand focus to someone else first.
        restore_previous_focus(app);
        let _ = window.hide();
        let app2 = app.clone();
        tauri::async_runtime::spawn(async move {
            teardown_page(&app2).await;
            if let Some(w) = app2.get_webview_window(GLANCE_POPOUT_WINDOW_LABEL) {
                let _ = w.close();
            }
        });
    } else {
        PREV_HWND.store(0, Ordering::SeqCst);
    }
}

fn ensure_window(app: &AppHandle) -> Result<tauri::WebviewWindow, String> {
    if let Some(w) = app.get_webview_window(GLANCE_POPOUT_WINDOW_LABEL) {
        return Ok(w);
    }

    let _guard = CREATE_LOCK
        .lock()
        .map_err(|_| "glance popout lock poisoned".to_string())?;
    if let Some(w) = app.get_webview_window(GLANCE_POPOUT_WINDOW_LABEL) {
        return Ok(w);
    }

    let builder = overlay_window_builder(app, GLANCE_POPOUT_WINDOW_LABEL, "glance-popout", "RuForge Glance", (420.0, 640.0))
        .min_inner_size(280.0, 320.0)
        .resizable(true)
        .transparent(false)
        .focused(true)
        .window_classname(OBS_COMPAT_WINDOW_CLASSNAME);
    let window = build_app_window(app, builder)?;
    let app_handle = app.clone();
    window.on_window_event(move |event| {
        if matches!(event, WindowEvent::Destroyed) {
            clear_session();
            let _ = glance_popout_page_close_sync(&app_handle);
        }
    });
    Ok(window)
}

fn glance_popout_page_close_sync(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let _ = glance_popout_page_close(app).await;
    });
}

#[tauri::command]
pub async fn glance_popout_open(app: AppHandle, args: GlancePopoutOpenArgs) -> Result<(), String> {
    let session = GlancePopoutSession {
        game_id: args.game_id,
        game_name: args.game_name,
        url: args.url,
        name: args.name,
        accent: args.accent,
        opacity: args.opacity,
    };
    validate_session(&session)?;

    remember_foreground_hwnd();
    let window = ensure_window(&app)?;
    place_window(&window, args.x, args.y, args.width, args.height)?;
    let _ = window.set_ignore_cursor_events(false);
    let _ = window.set_always_on_top(true);
    apply_opacity(&window, 1.0)?;
    if let Ok(mut slot) = SESSION.lock() {
        *slot = Some(session);
    }
    GHOSTED.store(false, Ordering::SeqCst);
    ACTIVE.store(true, Ordering::SeqCst);
    window.show().map_err(|e| e.to_string())?;
    window.set_focus().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn glance_popout_session(app: AppHandle) -> Result<Option<GlancePopoutSession>, String> {
    let _ = app;
    SESSION
        .lock()
        .map(|s| s.clone())
        .map_err(|_| "glance popout lock poisoned".to_string())
}

#[tauri::command]
pub fn glance_popout_update_pin(app: AppHandle, url: String, name: String) -> Result<(), String> {
    {
        let mut slot = SESSION
            .lock()
            .map_err(|_| "glance popout lock poisoned".to_string())?;
        let Some(session) = slot.as_mut() else {
            return Ok(());
        };
        if url.trim().is_empty() {
            session.url.clear();
            session.name.clear();
        } else {
            if !url.starts_with("https://") || name.trim().is_empty() {
                return Err("invalid".into());
            }
            session.url = url;
            session.name = name.trim().to_string();
        }
    }
    // Empty ping; pop-out pulls the session (localStorage `storage` is not reliable across windows).
    let _ = app.emit_to(
        EventTarget::webview_window(GLANCE_POPOUT_WINDOW_LABEL),
        "glance-popout-session",
        (),
    );
    Ok(())
}

#[tauri::command]
pub async fn glance_popout_close(app: AppHandle) -> Result<(), String> {
    destroy_glance_popout(&app);
    Ok(())
}

#[tauri::command]
pub fn glance_popout_is_open(app: AppHandle) -> bool {
    app.get_webview_window(GLANCE_POPOUT_WINDOW_LABEL)
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false)
        && ACTIVE.load(Ordering::SeqCst)
}

#[tauri::command]
pub fn glance_popout_set_opacity(app: AppHandle, opacity: f64) -> Result<(), String> {
    let window = app
        .get_webview_window(GLANCE_POPOUT_WINDOW_LABEL)
        .ok_or_else(|| "missing".to_string())?;
    apply_opacity(&window, opacity)?;
    if let Ok(mut slot) = SESSION.lock() {
        if let Some(session) = slot.as_mut() {
            session.opacity = opacity.clamp(0.4, 1.0);
        }
    }
    Ok(())
}

#[tauri::command]
pub fn glance_popout_set_ghosted(app: AppHandle, ghosted: bool) -> Result<(), String> {
    let _ = app;
    GHOSTED.store(ghosted, Ordering::SeqCst);
    Ok(())
}

#[tauri::command]
pub fn glance_popout_is_ghosted(app: AppHandle) -> bool {
    let _ = app;
    ACTIVE.load(Ordering::SeqCst) && GHOSTED.load(Ordering::SeqCst)
}

#[tauri::command]
pub async fn glance_popout_unghost(app: AppHandle) -> Result<(), String> {
    let window = app
        .get_webview_window(GLANCE_POPOUT_WINDOW_LABEL)
        .ok_or_else(|| "missing".to_string())?;
    GHOSTED.store(false, Ordering::SeqCst);
    let _ = window.set_ignore_cursor_events(false);
    apply_opacity(&window, 1.0)?;
    let _ = window.set_always_on_top(true);
    let _ = window.set_focus();
    let _ = app.emit_to(
        EventTarget::webview_window(GLANCE_POPOUT_WINDOW_LABEL),
        "glance-popout-unghost",
        (),
    );
    Ok(())
}
