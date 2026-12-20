//! The drag card once a drag leaves RuForge. The OS drag image only shows over targets that ask the
//! shell to draw it (File Explorer does, most chat apps and plain windows do not), so the same card
//! the in-app drag shows rides along in a click-through, always-on-top window that follows the cursor.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, Webview};
use tokio::sync::Notify;

use crate::app_window::{build_app_window, overlay_window_builder};
use crate::path_guard::truncate_on_char_boundary;

pub const CARD_LABEL: &str = "drag-card";
const CARD_CHANGED_EVENT: &str = "drag-card:changed";
const WINDOW_W: f64 = 288.0;
const WINDOW_H: f64 = 96.0;
/// The page insets the card so its whole shadow fits inside the window; the window starts just past
/// the cursor so the hotspot never lands on it. Physical pixels: the gap only has to clear the
/// hotspot, so it need not follow the scale of whichever monitor the cursor is on.
const CURSOR_DX: i32 = 2;
const CURSOR_DY: i32 = 4;

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DragCard {
    pub(super) title: String,
    pub(super) subtitle: String,
    pub(super) cover: Option<String>,
    #[serde(default)]
    stack: Vec<Option<String>>,
    /// Set here, never by the caller: the page echoes it back once this card is on screen.
    #[serde(default, skip_deserializing)]
    generation: u64,
}

/// The card shows one line of each and two stacked covers; anything longer is only memory.
const MAX_TEXT: usize = 512;
const MAX_STACK: usize = 2;

impl DragCard {
    fn clamp(&mut self) {
        self.title = truncate_on_char_boundary(&self.title, MAX_TEXT).to_string();
        self.subtitle = truncate_on_char_boundary(&self.subtitle, MAX_TEXT).to_string();
        self.stack.truncate(MAX_STACK);
    }
}

static CARD: Mutex<Option<DragCard>> = Mutex::new(None);
static GENERATION: AtomicU64 = AtomicU64::new(0);
static PAINTED: AtomicU64 = AtomicU64::new(0);
static PAINT_SIGNAL: Notify = Notify::const_new();
const PAINT_WAIT: Duration = Duration::from_millis(2_000);
static CREATE_LOCK: Mutex<()> = Mutex::new(());

/// The card the page set last, also read by surfaces that draw it themselves.
pub(super) fn current_card() -> Option<DragCard> {
    CARD.lock().ok().and_then(|slot| slot.clone())
}

fn ensure_card_window(app: &AppHandle) -> Result<(), String> {
    // A GTK drag carries the card as its own drag icon (`linux_drag`), so the window would only
    // cost a WebKit process that never shows.
    if cfg!(target_os = "linux") || app.get_webview_window(CARD_LABEL).is_some() {
        return Ok(());
    }
    let _guard = CREATE_LOCK.lock().map_err(|_| "drag card lock poisoned".to_string())?;
    if app.get_webview_window(CARD_LABEL).is_some() {
        return Ok(());
    }
    let builder = overlay_window_builder(app, CARD_LABEL, "drag-card", "RuForge", (WINDOW_W, WINDOW_H))
        .focused(false)
        .focusable(false)
        .disable_drag_drop_handler();
    let window = build_app_window(app, builder)?;
    // Click-through also keeps OLE from picking the card as the drop target under the cursor.
    let setup = crate::app_window::set_click_through(&window, true).and_then(|()| arm_webview(&window));
    if setup.is_err() {
        // A topmost window that is not click-through would catch the drop; the next press rebuilds it.
        let _ = window.destroy();
    }
    setup
}

/// During the drag the follower can only show the window with raw Win32 calls, and those never tell
/// WebView2 its host is visible, so it would stay blank. One real show off screen arms it; a raw
/// hide then keeps the window out of sight without un-arming the webview.
#[cfg(windows)]
fn arm_webview(window: &tauri::WebviewWindow) -> Result<(), String> {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{ShowWindow, SW_HIDE};

    window
        .set_position(tauri::PhysicalPosition::new(-32_000, -32_000))
        .map_err(|e| e.to_string())?;
    window.show().map_err(|e| e.to_string())?;
    let hwnd = window.hwnd().map_err(|e| e.to_string())?;
    let _ = unsafe { ShowWindow(HWND(hwnd.0), SW_HIDE) };
    Ok(())
}

#[cfg(not(windows))]
fn arm_webview(_window: &tauri::WebviewWindow) -> Result<(), String> {
    Ok(())
}

/// Loads the card page on the first press of a draggable card, so it is ready before a drag begins.
#[tauri::command]
pub async fn warm_drag_card(app: AppHandle, webview: Webview) -> Result<(), String> {
    if webview.label() != "main" {
        return Err("drag card is warmed from the main window only".into());
    }
    ensure_card_window(&app)
}

/// Called when an in-app drag starts. Resolves once the card page has painted this card, or after
/// [`PAINT_WAIT`]; the page caps its own wait far lower, so this only bounds a card that never paints.
#[tauri::command]
pub async fn prepare_drag_card(app: AppHandle, webview: Webview, mut card: DragCard) -> Result<(), String> {
    if webview.label() != "main" {
        return Err("drag card is set from the main window only".into());
    }
    card.clamp();
    let generation = GENERATION.fetch_add(1, Ordering::Relaxed) + 1;
    card.generation = generation;
    if let Ok(mut slot) = CARD.lock() {
        *slot = Some(card);
    }
    if cfg!(target_os = "linux") {
        return Ok(());
    }
    ensure_card_window(&app)?;
    // Paths stay out of the event; the card page pulls them through `drag_card`.
    app.emit_to(CARD_LABEL, CARD_CHANGED_EVENT, ()).map_err(|e| e.to_string())?;
    let deadline = tokio::time::Instant::now() + PAINT_WAIT;
    loop {
        let painted = PAINT_SIGNAL.notified();
        if PAINTED.load(Ordering::Relaxed) >= generation {
            return Ok(());
        }
        if tokio::time::timeout_at(deadline, painted).await.is_err() {
            return Ok(());
        }
    }
}

#[tauri::command]
pub fn drag_card(webview: Webview) -> Option<DragCard> {
    if webview.label() != CARD_LABEL {
        return None;
    }
    current_card()
}

#[tauri::command]
pub fn drag_card_painted(webview: Webview, generation: u64) {
    if webview.label() != CARD_LABEL {
        return;
    }
    PAINTED.fetch_max(generation.min(GENERATION.load(Ordering::Relaxed)), Ordering::Relaxed);
    PAINT_SIGNAL.notify_waiters();
}

/// Moves the card with the cursor until dropped, and hides it when dropped itself, so a drag that
/// errors or unwinds never leaves the card on screen. DoDragDrop owns the UI thread for the whole
/// drag, so a side thread drives the window with async Win32 calls that never wait on that thread.
#[cfg(windows)]
pub struct CardFollower {
    stop: std::sync::Arc<std::sync::atomic::AtomicBool>,
    thread: Option<std::thread::JoinHandle<()>>,
    hwnd: isize,
}

#[cfg(windows)]
impl CardFollower {
    pub fn start(app: &AppHandle) -> Option<Self> {
        use std::sync::atomic::AtomicBool;
        use std::sync::Arc;
        use windows::Win32::Foundation::{HWND, POINT};
        use windows::Win32::UI::WindowsAndMessaging::{
            GetCursorPos, SetWindowPos, HWND_TOPMOST, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOSIZE, SWP_SHOWWINDOW,
        };

        let window = app.get_webview_window(CARD_LABEL)?;
        let hwnd = window.hwnd().ok()?.0 as isize;
        let generation = GENERATION.load(Ordering::Relaxed);
        let stop = Arc::new(AtomicBool::new(false));
        let stopped = Arc::clone(&stop);
        let thread = std::thread::spawn(move || {
            let target = HWND(hwnd as *mut core::ffi::c_void);
            let mut last = POINT { x: i32::MIN, y: i32::MIN };
            let mut shown = false;
            while !stopped.load(Ordering::Relaxed) {
                // A fast drag starts before the card paints; until it does the window would hold the
                // last drag's card, so it follows hidden and shows the moment this card lands.
                let ready = PAINTED.load(Ordering::Relaxed) >= generation;
                let mut pt = POINT::default();
                if unsafe { GetCursorPos(&mut pt) }.is_ok() && ((pt.x, pt.y) != (last.x, last.y) || ready != shown) {
                    last = pt;
                    shown = ready;
                    let mut flags = SWP_NOSIZE | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS;
                    if ready {
                        flags |= SWP_SHOWWINDOW;
                    }
                    let _ = unsafe { SetWindowPos(target, Some(HWND_TOPMOST), pt.x + CURSOR_DX, pt.y + CURSOR_DY, 0, 0, flags) };
                }
                std::thread::sleep(std::time::Duration::from_millis(6));
            }
        });
        Some(Self { stop, thread: Some(thread), hwnd })
    }
}

#[cfg(windows)]
impl Drop for CardFollower {
    fn drop(&mut self) {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::WindowsAndMessaging::{ShowWindowAsync, SW_HIDE};

        self.stop.store(true, Ordering::Relaxed);
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
        let _ = unsafe { ShowWindowAsync(HWND(self.hwnd as *mut core::ffi::c_void), SW_HIDE) };
    }
}
