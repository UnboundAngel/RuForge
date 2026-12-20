//! Full-monitor in-game overlay (`rf-overlay`). Created on first use, then hidden; destroyed with main.
//! Foreground tracking uses SetWinEventHook (no poll loop) so the hotkey can unregister while main
//! is in front without depending on game detection.

use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Mutex, OnceLock};
use std::thread::{self, JoinHandle};

use serde::{Deserialize, Serialize};
use tauri::{
    AppHandle, Emitter, EventTarget, Manager, PhysicalPosition, PhysicalSize, WindowEvent,
};

use crate::commands::private_mailbox::PrivateMailbox;
use crate::app_window::{build_app_window, overlay_window_builder};
use crate::window_classname::OBS_COMPAT_WINDOW_CLASSNAME;

pub const GAME_OVERLAY_LABEL: &str = "rf-overlay";
pub const GAME_OVERLAY_FG_EVENT: &str = "game-overlay-fg";
pub const GAME_OVERLAY_ARRANGE_EVENT: &str = "game-overlay-arrange";
pub const GAME_OVERLAY_SESSION_EVENT: &str = "game-overlay-session";

static CREATE_LOCK: Mutex<()> = Mutex::new(());
static ACTIVE: AtomicBool = AtomicBool::new(false);
static ENABLED: AtomicBool = AtomicBool::new(false);
static MAIN_FOREGROUND: AtomicBool = AtomicBool::new(false);
static PREV_HWND: AtomicUsize = AtomicUsize::new(0);
static SESSION: Mutex<Option<GameOverlaySession>> = Mutex::new(None);
static WATCHER: Mutex<Option<WatcherCtrl>> = Mutex::new(None);
static APP_FOR_HOOK: OnceLock<AppHandle> = OnceLock::new();

struct WatcherCtrl {
    stop: std::sync::Arc<AtomicBool>,
    thread: Option<JoinHandle<()>>,
    #[cfg(windows)]
    thread_id: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameOverlaySession {
    pub arrange_mode: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub focus_panel: Option<String>,
    pub accent: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameOverlayFgState {
    pub main_foreground: bool,
    pub exclusive_fullscreen: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameOverlayOpenArgs {
    #[serde(default)]
    pub arrange_mode: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub focus_panel: Option<String>,
    pub accent: String,
}

pub fn is_exclusive_d3d_fullscreen() -> bool {
    #[cfg(windows)]
    {
        use windows::Win32::UI::Shell::{SHQueryUserNotificationState, QUNS_RUNNING_D3D_FULL_SCREEN};
        matches!(
            unsafe { SHQueryUserNotificationState() },
            Ok(s) if s == QUNS_RUNNING_D3D_FULL_SCREEN
        )
    }
    #[cfg(not(windows))]
    {
        false
    }
}

#[cfg(windows)]
fn hwnd_is_or_under(fg: windows::Win32::Foundation::HWND, root: windows::Win32::Foundation::HWND) -> bool {
    use windows::Win32::UI::WindowsAndMessaging::{GetAncestor, GA_ROOT};
    if fg.0.is_null() || root.0.is_null() {
        return false;
    }
    if fg == root {
        return true;
    }
    let ancestor = unsafe { GetAncestor(fg, GA_ROOT) };
    ancestor == root
}

#[cfg(windows)]
fn main_window_hwnd(app: &AppHandle) -> Option<windows::Win32::Foundation::HWND> {
    app.get_webview_window("main")
        .and_then(|w| w.hwnd().ok())
}

#[cfg(windows)]
fn read_main_foreground(app: &AppHandle) -> bool {
    use windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow;
    let fg = unsafe { GetForegroundWindow() };
    let Some(main) = main_window_hwnd(app) else {
        return false;
    };
    hwnd_is_or_under(fg, main)
}

#[cfg(not(windows))]
fn read_main_foreground(app: &AppHandle) -> bool {
    app.get_webview_window("main")
        .and_then(|w| w.is_focused().ok())
        .unwrap_or(false)
}

fn publish_fg_state(app: &AppHandle) {
    let state = GameOverlayFgState {
        main_foreground: MAIN_FOREGROUND.load(Ordering::SeqCst),
        exclusive_fullscreen: is_exclusive_d3d_fullscreen(),
    };
    if let Some(mailbox) = app.try_state::<PrivateMailbox>() {
        if let Ok(payload) = serde_json::to_value(&state) {
            let _ = mailbox.put("game-overlay-fg", payload);
        }
    }
    let _ = app.emit_to(EventTarget::webview_window("main"), GAME_OVERLAY_FG_EVENT, ());
}

fn refresh_main_foreground(app: &AppHandle) {
    let next = read_main_foreground(app);
    let prev = MAIN_FOREGROUND.swap(next, Ordering::SeqCst);
    if prev != next {
        publish_fg_state(app);
    }
}

#[cfg(windows)]
unsafe extern "system" fn overlay_win_event_proc(
    _hook: windows::Win32::UI::Accessibility::HWINEVENTHOOK,
    event: u32,
    _hwnd: windows::Win32::Foundation::HWND,
    _id_object: i32,
    _id_child: i32,
    _id_event_thread: u32,
    _dwms_event_time: u32,
) {
    use windows::Win32::UI::WindowsAndMessaging::EVENT_SYSTEM_FOREGROUND;
    if event != EVENT_SYSTEM_FOREGROUND {
        return;
    }
    if let Some(app) = APP_FOR_HOOK.get() {
        refresh_main_foreground(app);
    }
}

fn stop_watcher() {
    let mut slot = match WATCHER.lock() {
        Ok(g) => g,
        Err(_) => return,
    };
    let Some(mut ctrl) = slot.take() else {
        return;
    };
    ctrl.stop.store(true, Ordering::SeqCst);
    #[cfg(windows)]
    {
        use windows::Win32::Foundation::{LPARAM, WPARAM};
        use windows::Win32::UI::WindowsAndMessaging::{PostThreadMessageW, WM_QUIT};
        if ctrl.thread_id != 0 {
            let _ = unsafe {
                PostThreadMessageW(ctrl.thread_id, WM_QUIT, WPARAM(0), LPARAM(0))
            };
        }
    }
    // Detached, not joined: this runs on the main thread, and the watcher's own hook callback can
    // need the main thread (window handles), so a join could deadlock. WM_QUIT ends it on its own.
    drop(ctrl.thread.take());
}

fn start_watcher(app: &AppHandle) {
    let _ = APP_FOR_HOOK.set(app.clone());
    {
        let guard = match WATCHER.lock() {
            Ok(g) => g,
            Err(_) => return,
        };
        if guard.is_some() {
            return;
        }
    }

    let stop = std::sync::Arc::new(AtomicBool::new(false));
    let stop_thread = stop.clone();
    let app_thread = app.clone();

    #[cfg(windows)]
    {
        use windows::Win32::UI::Accessibility::{SetWinEventHook, UnhookWinEvent};
        use windows::Win32::UI::WindowsAndMessaging::{
            DispatchMessageW, GetMessageW, TranslateMessage, EVENT_SYSTEM_FOREGROUND, MSG,
            WINEVENT_OUTOFCONTEXT,
        };

        let (tid_tx, tid_rx) = std::sync::mpsc::channel::<u32>();
        let handle = thread::spawn(move || {
            // Create the message queue before publishing the id, or an early WM_QUIT is dropped.
            let mut msg = MSG::default();
            let _ = unsafe {
                windows::Win32::UI::WindowsAndMessaging::PeekMessageW(
                    &mut msg,
                    None,
                    0,
                    0,
                    windows::Win32::UI::WindowsAndMessaging::PM_NOREMOVE,
                )
            };
            let tid = unsafe { windows::Win32::System::Threading::GetCurrentThreadId() };
            let _ = tid_tx.send(tid);
            let hook = unsafe {
                SetWinEventHook(
                    EVENT_SYSTEM_FOREGROUND,
                    EVENT_SYSTEM_FOREGROUND,
                    None,
                    Some(overlay_win_event_proc),
                    0,
                    0,
                    WINEVENT_OUTOFCONTEXT,
                )
            };
            refresh_main_foreground(&app_thread);
            publish_fg_state(&app_thread);
            if hook.is_invalid() {
                return;
            }
            while !stop_thread.load(Ordering::SeqCst) {
                let ok = unsafe { GetMessageW(&mut msg, None, 0, 0) };
                if ok.0 == 0 || ok.0 == -1 {
                    break;
                }
                unsafe {
                    let _ = TranslateMessage(&msg);
                    DispatchMessageW(&msg);
                }
            }
            let _ = unsafe { UnhookWinEvent(hook) };
        });
        let thread_id = tid_rx.recv().unwrap_or(0);
        if let Ok(mut guard) = WATCHER.lock() {
            *guard = Some(WatcherCtrl {
                stop,
                thread: Some(handle),
                thread_id,
            });
        }
    }

    #[cfg(not(windows))]
    {
        let _ = (stop_thread, app_thread);
        refresh_main_foreground(app);
        publish_fg_state(app);
        if let Ok(mut guard) = WATCHER.lock() {
            *guard = Some(WatcherCtrl {
                stop,
                thread: None,
            });
        }
    }
}

fn cover_foreground_monitor(app: &AppHandle, window: &tauri::WebviewWindow) -> Result<(), String> {
    #[cfg(windows)]
    {
        use windows::Win32::Graphics::Gdi::{
            GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
        };
        use windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow;

        let fg = unsafe { GetForegroundWindow() };
        let hwnd = if fg.0.is_null() {
            app.get_webview_window("main")
                .and_then(|m| m.hwnd().ok())
                .ok_or_else(|| "no monitor".to_string())?
        } else {
            fg
        };
        let hmon = unsafe { MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST) };
        if hmon.is_invalid() {
            return Err("no monitor".into());
        }
        let mut info = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        if !unsafe { GetMonitorInfoW(hmon, &mut info) }.as_bool() {
            return Err("no monitor".into());
        }
        let rc = info.rcMonitor;
        let x = rc.left;
        let y = rc.top;
        let width = (rc.right - rc.left).max(1) as u32;
        let height = (rc.bottom - rc.top).max(1) as u32;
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
    #[cfg(not(windows))]
    {
        let monitor = app
            .primary_monitor()
            .ok()
            .flatten()
            .ok_or_else(|| "no monitor".to_string())?;
        let pos = monitor.position();
        let size = monitor.size();
        window
            .set_position(PhysicalPosition::new(pos.x, pos.y))
            .map_err(|e| e.to_string())?;
        window
            .set_size(PhysicalSize::new(size.width, size.height))
            .map_err(|e| e.to_string())?;
        Ok(())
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

fn restore_previous_focus() {
    #[cfg(windows)]
    {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::WindowsAndMessaging::{
            IsWindow, SetForegroundWindow,
        };
        let raw = PREV_HWND.swap(0, Ordering::SeqCst);
        if raw == 0 {
            return;
        }
        let hwnd = HWND(raw as *mut _);
        if unsafe { IsWindow(Some(hwnd)).as_bool() } {
            let _ = unsafe { SetForegroundWindow(hwnd) };
        }
    }
}

fn emit_arrange(app: &AppHandle, active: bool) {
    let payload = serde_json::json!({ "active": active });
    for label in ["mini", "music-mini", "glance-popout", "main"] {
        let _ = app.emit_to(EventTarget::webview_window(label), GAME_OVERLAY_ARRANGE_EVENT, &payload);
    }
}

fn raise_arrange_windows(app: &AppHandle) {
    for label in ["mini", "music-mini", "glance-popout"] {
        if let Some(w) = app.get_webview_window(label) {
            if w.is_visible().unwrap_or(false) {
                let _ = w.set_always_on_top(true);
            }
        }
    }
}

fn ensure_window(app: &AppHandle) -> Result<tauri::WebviewWindow, String> {
    if let Some(w) = app.get_webview_window(GAME_OVERLAY_LABEL) {
        return Ok(w);
    }

    let _guard = CREATE_LOCK
        .lock()
        .map_err(|_| "game overlay lock poisoned".to_string())?;
    if let Some(w) = app.get_webview_window(GAME_OVERLAY_LABEL) {
        return Ok(w);
    }

    let builder = overlay_window_builder(app, GAME_OVERLAY_LABEL, "rf-overlay", "RuForge Overlay", (1280.0, 720.0))
        .focused(true)
        .window_classname(OBS_COMPAT_WINDOW_CLASSNAME);
    let window = build_app_window(app, builder)?;
    let app_handle = app.clone();
    window.on_window_event(move |event| {
        if matches!(event, WindowEvent::Destroyed) && ACTIVE.load(Ordering::SeqCst) {
            ACTIVE.store(false, Ordering::SeqCst);
            let _ = SESSION.lock().map(|mut g| g.take());
            emit_arrange(&app_handle, false);
            restore_previous_focus();
        }
    });
    Ok(window)
}

fn hide_overlay(app: &AppHandle) {
    let was_active = ACTIVE.swap(false, Ordering::SeqCst);
    let _ = SESSION.lock().map(|mut g| g.take());
    if let Some(window) = app.get_webview_window(GAME_OVERLAY_LABEL) {
        let _ = window.set_ignore_cursor_events(false);
        let _ = window.hide();
    }
    if was_active {
        emit_arrange(app, false);
        restore_previous_focus();
    }
}

fn emit_session(app: &AppHandle, session: &GameOverlaySession) {
    let _ = app.emit_to(
        EventTarget::webview_window(GAME_OVERLAY_LABEL),
        GAME_OVERLAY_SESSION_EVENT,
        session,
    );
}

/// Arrange = interactive + dim; locked (`arrange_mode: false`) = click-through, pinned widgets only.
#[tauri::command]
pub fn game_overlay_set_arrange(app: AppHandle, arrange: bool) -> Result<(), String> {
    if !ACTIVE.load(Ordering::SeqCst) {
        return Err("overlay closed".into());
    }
    let window = app
        .get_webview_window(GAME_OVERLAY_LABEL)
        .ok_or_else(|| "missing".to_string())?;
    let mut session = SESSION
        .lock()
        .map_err(|_| "game overlay lock poisoned".to_string())?
        .clone()
        .ok_or_else(|| "no session".to_string())?;
    session.arrange_mode = arrange;
    {
        let mut guard = SESSION
            .lock()
            .map_err(|_| "game overlay lock poisoned".to_string())?;
        *guard = Some(session.clone());
    }
    if arrange {
        remember_foreground_hwnd();
        let _ = window.set_ignore_cursor_events(false);
        let _ = window.set_always_on_top(true);
        let _ = window.set_focus();
        emit_arrange(&app, true);
        raise_arrange_windows(&app);
    } else {
        let _ = crate::app_window::set_click_through(&window, true);
        emit_arrange(&app, false);
        // Hand the game focus back while the locked overlay stays painted click-through.
        restore_previous_focus();
    }
    emit_session(&app, &session);
    Ok(())
}

pub fn destroy_game_overlay(app: &AppHandle) {
    ENABLED.store(false, Ordering::SeqCst);
    stop_watcher();
    ACTIVE.store(false, Ordering::SeqCst);
    let _ = SESSION.lock().map(|mut g| g.take());
    if let Some(window) = app.get_webview_window(GAME_OVERLAY_LABEL) {
        let _ = window.hide();
        let _ = window.close();
    }
}

#[tauri::command]
pub fn game_overlay_set_enabled(app: AppHandle, enabled: bool) -> Result<(), String> {
    ENABLED.store(enabled, Ordering::SeqCst);
    if enabled {
        start_watcher(&app);
        refresh_main_foreground(&app);
        publish_fg_state(&app);
    } else {
        hide_overlay(&app);
        stop_watcher();
    }
    Ok(())
}

#[tauri::command]
pub fn game_overlay_fg_state(app: AppHandle) -> GameOverlayFgState {
    let main_foreground = if ENABLED.load(Ordering::SeqCst) {
        MAIN_FOREGROUND.load(Ordering::SeqCst)
    } else {
        read_main_foreground(&app)
    };
    GameOverlayFgState {
        main_foreground,
        exclusive_fullscreen: is_exclusive_d3d_fullscreen(),
    }
}

#[tauri::command]
pub fn game_overlay_is_exclusive_fullscreen() -> bool {
    is_exclusive_d3d_fullscreen()
}

#[tauri::command]
pub fn game_overlay_is_open(app: AppHandle) -> bool {
    app.get_webview_window(GAME_OVERLAY_LABEL)
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false)
        && ACTIVE.load(Ordering::SeqCst)
}

#[tauri::command]
pub fn game_overlay_session() -> Result<Option<GameOverlaySession>, String> {
    SESSION
        .lock()
        .map(|s| s.clone())
        .map_err(|_| "game overlay lock poisoned".to_string())
}

#[tauri::command]
pub async fn game_overlay_open(app: AppHandle, args: GameOverlayOpenArgs) -> Result<(), String> {
    if !ENABLED.load(Ordering::SeqCst) {
        return Err("overlay disabled".into());
    }
    if read_main_foreground(&app) {
        return Err("main foreground".into());
    }
    if is_exclusive_d3d_fullscreen() {
        return Err("exclusive fullscreen".into());
    }

    remember_foreground_hwnd();
    let arrange = args.arrange_mode;
    let session = GameOverlaySession {
        arrange_mode: arrange,
        focus_panel: args.focus_panel,
        accent: args.accent,
    };
    {
        let mut guard = SESSION
            .lock()
            .map_err(|_| "game overlay lock poisoned".to_string())?;
        *guard = Some(session.clone());
    }

    let window = ensure_window(&app)?;
    cover_foreground_monitor(&app, &window)?;
    let _ = window.set_always_on_top(true);
    let _ = crate::app_window::set_click_through(&window, !arrange);
    ACTIVE.store(true, Ordering::SeqCst);
    window.show().map_err(|e| e.to_string())?;
    if arrange {
        window.set_focus().map_err(|e| e.to_string())?;
        emit_arrange(&app, true);
        raise_arrange_windows(&app);
    } else {
        emit_arrange(&app, false);
        restore_previous_focus();
    }
    emit_session(&app, &session);
    Ok(())
}

#[tauri::command]
pub async fn game_overlay_close(app: AppHandle) -> Result<(), String> {
    hide_overlay(&app);
    Ok(())
}

#[tauri::command]
pub async fn game_overlay_toggle(app: AppHandle, args: GameOverlayOpenArgs) -> Result<bool, String> {
    if game_overlay_is_open(app.clone()) {
        hide_overlay(&app);
        return Ok(false);
    }
    game_overlay_open(app, args).await?;
    Ok(true)
}

#[tauri::command]
pub fn game_overlay_raise_arrange(app: AppHandle) -> Result<(), String> {
    if ACTIVE.load(Ordering::SeqCst) {
        raise_arrange_windows(&app);
    }
    Ok(())
}
