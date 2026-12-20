//! The Win32 half: a child window of main that answers hit tests with `HTMAXBUTTON`. Windows only
//! opens the snap flyout for a real non-client maximize button, which the webview cannot be.

use std::sync::atomic::{AtomicIsize, Ordering};

use tauri::{AppHandle, Emitter, EventTarget};
use windows::core::{w, PCWSTR};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    TrackMouseEvent, TME_LEAVE, TME_NONCLIENT, TRACKMOUSEEVENT,
};
use windows::Win32::UI::Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DestroyWindow, IsWindow, IsZoomed, LoadCursorW, SendMessageW, SetCursor,
    SetWindowPos, HTMAXBUTTON, HWND_TOP, IDC_ARROW, SC_MAXIMIZE, SC_RESTORE, SWP_NOACTIVATE,
    WINDOW_EX_STYLE, WM_NCDESTROY, WM_NCHITTEST, WM_NCLBUTTONDOWN, WM_NCLBUTTONUP,
    WM_NCMOUSELEAVE, WM_SETCURSOR, WM_SYSCOMMAND, WS_CHILD, WS_VISIBLE,
};

/// Payload is whether the pointer is over the box; the page mirrors it as the button's hover look.
const HOVER_EVENT: &str = "rf-snap-hover";
const SUBCLASS_ID: usize = 0x7266_736e_6170;

/// Only touched on the main thread; atomic so it can be a plain static.
static CHILD: AtomicIsize = AtomicIsize::new(0);

pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

struct HoverState {
    app: AppHandle,
    parent: isize,
    hovering: bool,
}

impl HoverState {
    fn set_hovering(&mut self, hovering: bool) {
        if self.hovering == hovering {
            return;
        }
        self.hovering = hovering;
        let _ = self
            .app
            .emit_to(EventTarget::webview_window("main"), HOVER_EVENT, hovering);
    }
}

fn hwnd(raw: isize) -> HWND {
    HWND(raw as *mut _)
}

fn live_child() -> Option<HWND> {
    let raw = CHILD.load(Ordering::Acquire);
    (raw != 0 && unsafe { IsWindow(Some(hwnd(raw))) }.as_bool()).then(|| hwnd(raw))
}

/// Creates the box or moves it, raising it each time: webviews created later stack above it.
pub fn place(parent: isize, r: Rect, app: AppHandle) {
    let parent_hwnd = hwnd(parent);
    if !unsafe { IsWindow(Some(parent_hwnd)) }.as_bool() {
        return;
    }
    if let Some(child) = live_child() {
        let _ = unsafe {
            SetWindowPos(child, Some(HWND_TOP), r.x, r.y, r.width, r.height, SWP_NOACTIVATE)
        };
        return;
    }
    let created = unsafe {
        CreateWindowExW(
            WINDOW_EX_STYLE(0),
            w!("STATIC"),
            PCWSTR::null(),
            WS_CHILD | WS_VISIBLE,
            r.x,
            r.y,
            r.width,
            r.height,
            Some(parent_hwnd),
            None,
            None,
            None,
        )
    };
    let Ok(child) = created else {
        return;
    };
    let state = Box::into_raw(Box::new(HoverState {
        app,
        parent,
        hovering: false,
    }));
    if !unsafe { SetWindowSubclass(child, Some(subclass_proc), SUBCLASS_ID, state as usize) }
        .as_bool()
    {
        drop(unsafe { Box::from_raw(state) });
        let _ = unsafe { DestroyWindow(child) };
        return;
    }
    CHILD.store(child.0 as isize, Ordering::Release);
}

pub fn remove() {
    let raw = CHILD.swap(0, Ordering::AcqRel);
    if raw != 0 {
        let _ = unsafe { DestroyWindow(hwnd(raw)) };
    }
}

fn track_leave(child: HWND) {
    let mut tme = TRACKMOUSEEVENT {
        cbSize: std::mem::size_of::<TRACKMOUSEEVENT>() as u32,
        dwFlags: TME_LEAVE | TME_NONCLIENT,
        hwndTrack: child,
        dwHoverTime: 0,
    };
    let _ = unsafe { TrackMouseEvent(&mut tme) };
}

fn toggle_maximize(parent: HWND) {
    let command = if unsafe { IsZoomed(parent) }.as_bool() {
        SC_RESTORE
    } else {
        SC_MAXIMIZE
    };
    unsafe { SendMessageW(parent, WM_SYSCOMMAND, Some(WPARAM(command as usize)), None) };
}

unsafe extern "system" fn subclass_proc(
    child: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
    _subclass_id: usize,
    ref_data: usize,
) -> LRESULT {
    let state = unsafe { (ref_data as *mut HoverState).as_mut() };
    let on_max = wparam.0 == HTMAXBUTTON as usize;
    match (msg, state) {
        (WM_NCDESTROY, state) => {
            unsafe {
                let _ = RemoveWindowSubclass(child, Some(subclass_proc), SUBCLASS_ID);
            }
            if let Some(state) = state {
                state.set_hovering(false);
                drop(unsafe { Box::from_raw(state as *mut HoverState) });
            }
            let _ = CHILD.compare_exchange(child.0 as isize, 0, Ordering::AcqRel, Ordering::Acquire);
        }
        (WM_NCHITTEST, Some(state)) => {
            if !state.hovering {
                track_leave(child);
            }
            state.set_hovering(true);
            return LRESULT(HTMAXBUTTON as isize);
        }
        (WM_NCMOUSELEAVE, Some(state)) => state.set_hovering(false),
        (WM_NCLBUTTONDOWN, Some(_)) if on_max => return LRESULT(0),
        (WM_NCLBUTTONUP, Some(state)) if on_max => {
            toggle_maximize(hwnd(state.parent));
            return LRESULT(0);
        }
        (WM_SETCURSOR, Some(_)) => {
            if let Ok(cursor) = unsafe { LoadCursorW(None, IDC_ARROW) } {
                unsafe { SetCursor(Some(cursor)) };
            }
            return LRESULT(1);
        }
        _ => {}
    }
    unsafe { DefSubclassProc(child, msg, wparam, lparam) }
}
