//! Whether this desktop can host the always-on-top, transparent island overlay. Windows and macOS
//! always can. On Linux it needs an X11 backend (client positioning and always-on-top do not exist
//! for normal Wayland windows) and a compositing manager (otherwise a transparent window is black).

#[cfg(any(target_os = "linux", test))]
fn x11_backend(
    gdk_backend: Option<&str>,
    session_type: Option<&str>,
    wayland_display: Option<&str>,
    display: Option<&str>,
) -> bool {
    let has_display = display.is_some_and(|d| !d.is_empty());
    match gdk_backend.map(|b| b.trim_start_matches(',')) {
        Some(b) if b.starts_with("x11") => has_display,
        Some(b) if b.starts_with("wayland") => false,
        // GTK prefers Wayland whenever the session offers it.
        _ => {
            !is_wayland_session(session_type, wayland_display) && has_display
        }
    }
}

/// The login session, not the GDK backend: RuForge forces XWayland, so GDK_BACKEND says x11 on Wayland.
#[cfg(any(target_os = "linux", test))]
fn is_wayland_session(session_type: Option<&str>, wayland_display: Option<&str>) -> bool {
    session_type == Some("wayland") || wayland_display.is_some_and(|d| !d.is_empty())
}

#[cfg(target_os = "linux")]
fn session_has_x11() -> bool {
    let var = |k: &str| std::env::var(k).ok();
    x11_backend(
        var("GDK_BACKEND").as_deref(),
        var("XDG_SESSION_TYPE").as_deref(),
        var("WAYLAND_DISPLAY").as_deref(),
        var("DISPLAY").as_deref(),
    )
}

/// GTK is main-thread only, so the screen is asked there.
#[cfg(target_os = "linux")]
pub fn screen_composited(app: &tauri::AppHandle) -> bool {
    use gtk::prelude::*;
    let (tx, rx) = std::sync::mpsc::channel();
    let sent = app.run_on_main_thread(move || {
        let on = gtk::gdk::Screen::default().is_some_and(|s| s.is_composited());
        let _ = tx.send(on);
    });
    sent.is_ok() && rx.recv_timeout(std::time::Duration::from_secs(2)).unwrap_or(false)
}

pub fn supported(app: &tauri::AppHandle) -> bool {
    #[cfg(target_os = "linux")]
    {
        use std::sync::OnceLock;
        static SUPPORTED: OnceLock<bool> = OnceLock::new();
        *SUPPORTED.get_or_init(|| session_has_x11() && screen_composited(app))
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = app;
        true
    }
}

#[tauri::command]
pub async fn island_overlay_supported(app: tauri::AppHandle) -> bool {
    tauri::async_runtime::spawn_blocking(move || supported(&app))
        .await
        .unwrap_or(false)
}

/// Global shortcuts are X11 key grabs, which on a Wayland session only fire while an XWayland window is focused.
#[tauri::command]
pub fn desktop_session_is_wayland() -> bool {
    #[cfg(target_os = "linux")]
    {
        let var = |k: &str| std::env::var(k).ok();
        is_wayland_session(var("XDG_SESSION_TYPE").as_deref(), var("WAYLAND_DISPLAY").as_deref())
    }
    #[cfg(not(target_os = "linux"))]
    {
        false
    }
}

#[cfg(test)]
mod tests {
    use super::{is_wayland_session, x11_backend};

    #[test]
    fn wayland_is_the_login_session() {
        assert!(is_wayland_session(Some("wayland"), None));
        assert!(is_wayland_session(None, Some("wayland-0")));
        assert!(!is_wayland_session(Some("x11"), None));
        assert!(!is_wayland_session(Some("x11"), Some("")));
        assert!(!is_wayland_session(None, None));
    }

    #[test]
    fn forced_x11_needs_a_display() {
        assert!(x11_backend(Some("x11"), Some("wayland"), Some("wayland-0"), Some(":0")));
        assert!(!x11_backend(Some("x11"), None, None, None));
    }

    #[test]
    fn native_wayland_is_refused() {
        assert!(!x11_backend(Some("wayland"), Some("wayland"), Some("wayland-0"), Some(":0")));
        assert!(!x11_backend(None, Some("wayland"), None, Some(":0")));
        assert!(!x11_backend(None, None, Some("wayland-0"), Some(":0")));
    }

    #[test]
    fn plain_x11_session_is_fine() {
        assert!(x11_backend(None, Some("x11"), None, Some(":0")));
        assert!(!x11_backend(None, Some("tty"), None, None));
    }
}
