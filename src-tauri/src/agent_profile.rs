//! Debug builds started by `scripts/dev/agent-app.mjs` run as a second, hidden RuForge so agents can
//! screenshot and record the real app without taking over the maintainer's dev window. The
//! identifier is what Tauri keys app data, the WebView2 profile and the single-instance lock on, so
//! changing it before the builder runs isolates all three at once.

const ENV_FLAG: &str = "RUFORGE_AGENT_PROFILE";
const IDENTIFIER_SUFFIX: &str = ".agent";

// Far past any real monitor layout, but not Windows' -32000 minimized sentinel, which some
// window code treats as "minimized" and skips painting for.
#[cfg(windows)]
const OFFSCREEN: i32 = -20000;

pub fn active() -> bool {
    cfg!(debug_assertions) && std::env::var_os(ENV_FLAG).is_some_and(|v| v == "1")
}

const WEBVIEW2_ARGS: &str = "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS";

/// CDP has no read-only mode: whoever reaches the port drives the window. So a debug build opens it
/// only as the agent copy, whatever the shell or a script passes in, and the maintainer's own window
/// stays out of reach. Agents read that window through its console log (`scripts/dev/dev-logs.mjs`).
/// Runs first thing in `run()`, before any thread or webview exists.
pub fn close_cdp_unless_agent() {
    if !cfg!(debug_assertions) || active() {
        return;
    }
    let Some(args) = std::env::var_os(WEBVIEW2_ARGS) else {
        return;
    };
    let args = args.to_string_lossy().into_owned();
    let kept = strip_cdp_args(&args);
    if kept == args {
        return;
    }
    if kept.is_empty() {
        std::env::remove_var(WEBVIEW2_ARGS);
    } else {
        std::env::set_var(WEBVIEW2_ARGS, kept);
    }
    eprintln!(
        "[ruforge] CDP stays closed on this window; agents drive `node scripts/dev/agent-app.mjs start` and read logs with `node scripts/dev/dev-logs.mjs`."
    );
}

fn strip_cdp_args(args: &str) -> String {
    args.split_whitespace()
        .filter(|a| !a.starts_with("--remote-debugging"))
        .collect::<Vec<_>>()
        .join(" ")
}

pub fn apply<R: tauri::Runtime>(context: &mut tauri::Context<R>) {
    if !active() {
        return;
    }
    let config = context.config_mut();
    if !config.identifier.ends_with(IDENTIFIER_SUFFIX) {
        config.identifier.push_str(IDENTIFIER_SUFFIX);
    }
    // Config x/y cannot do this: tao drops a start position that lies on no monitor and falls back
    // to the default cascade slot on screen. So the window starts hidden and `park` moves it.
    for window in config.app.windows.iter_mut().filter(|w| w.label == "main") {
        window.title = "RuForge Agent".into();
        window.visible = false;
        window.skip_taskbar = true;
        window.focus = false;
    }
}

/// Shows the hidden main window far off-screen without activating it, so WebView2 keeps painting
/// for CDP captures while the maintainer's focus, screen and taskbar stay untouched.
#[cfg(windows)]
pub fn park<R: tauri::Runtime>(app: &tauri::App<R>) {
    use tauri::Manager;
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{SetWindowPos, SWP_NOACTIVATE, SWP_NOSIZE, SWP_NOZORDER, SWP_SHOWWINDOW};

    if !active() {
        return;
    }
    let Some(main) = app.get_webview_window("main") else {
        return;
    };
    let Ok(raw) = main.hwnd() else {
        return;
    };
    let hwnd = HWND(raw.0 as isize as *mut core::ffi::c_void);
    let flags = SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_SHOWWINDOW;
    let _ = unsafe { SetWindowPos(hwnd, None, OFFSCREEN, OFFSCREEN, 0, 0, flags) };
    // Showing an app window adds a taskbar button even when it was skipped while hidden.
    let _ = main.set_skip_taskbar(true);
}

#[cfg(not(windows))]
pub fn park<R: tauri::Runtime>(_app: &tauri::App<R>) {}

#[cfg(test)]
mod tests {
    use super::strip_cdp_args;

    #[test]
    fn strips_only_the_debugging_flags() {
        assert_eq!(
            strip_cdp_args("--disable-gpu --remote-debugging-port=9222  --remote-debugging-pipe --foo=a,b"),
            "--disable-gpu --foo=a,b"
        );
        assert_eq!(strip_cdp_args("--remote-debugging-port=9222"), "");
    }
}
