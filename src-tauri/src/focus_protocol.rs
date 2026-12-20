//! V1.1 focus-only custom protocol bridge (`ruforge://focus`).
//!
//! External trigger: another app, the OS, or the user opens `ruforge://focus` (for example
//! from a browser bookmark, Companion localhost page, or `start ruforge://focus` on Windows).
//! The handler only raises the existing main RuForge window. It does not read query params,
//! paths, media IDs, download URLs, or command names, so it cannot enqueue downloads or mutate
//! the library.

use tauri::{AppHandle, Emitter, EventTarget, Manager};

/// Emitted to the main webview for a second JS focus pass (tray menu, deep link).
pub const TRAY_SHOW_MAIN_EVENT: &str = "ruforge:tray-show-main";

const SCHEME_PREFIX: &str = "ruforge://";

/// Fail-closed allowlist: exact focus route only (`ruforge://focus`, optional trailing slash).
pub fn is_focus_only_url(raw: &str) -> bool {
    let s = raw.trim();
    if s.len() < SCHEME_PREFIX.len() + 5 {
        return false;
    }
    if !s[..SCHEME_PREFIX.len()].eq_ignore_ascii_case(SCHEME_PREFIX) {
        return false;
    }
    let rest = &s[SCHEME_PREFIX.len()..];
    if rest.contains('?') || rest.contains('#') {
        return false;
    }
    let rest = rest.trim_end_matches('/');
    if rest.contains('/') {
        return false;
    }
    rest.eq_ignore_ascii_case("focus")
}

pub fn try_focus_from_url_str(app: &AppHandle, raw: &str) {
    if is_focus_only_url(raw) {
        request_show_main(app);
    } else {
        crate::rf_log!(
            "core.focus-protocol",
            log::Level::Info,
            "ignored deep link (not ruforge://focus)"
        );
    }
}

pub fn request_show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
    let _ = app.emit_to(
        EventTarget::webview_window("main"),
        TRAY_SHOW_MAIN_EVENT,
        (),
    );
}

pub fn setup_focus_protocol(app: &tauri::App) -> Result<(), String> {
    use tauri_plugin_deep_link::DeepLinkExt;

    // A dev build must not repoint the release's ruforge:// handler at target/debug: the browser or
    // OS would later launch that bare binary with no dev server behind it. The identifier check alone
    // missed plain `tauri dev` (no tauri.dev.conf.json), so any debug build is excluded too.
    // A Store install declares ruforge:// in its manifest, and its HKCU writes stay inside the package.
    // A .deb ships a system .desktop file with the scheme already, so a per-user copy would only shadow it.
    #[cfg(any(windows, target_os = "linux"))]
    if !cfg!(debug_assertions)
        && !app.config().identifier.ends_with(".dev")
        && !crate::commands::store_install::is_packaged()
        && tauri::utils::platform::bundle_type() != Some(tauri::utils::config::BundleType::Deb)
    {
        if let Err(e) = app.deep_link().register_all() {
            crate::rf_log!(
                "core.focus-protocol",
                log::Level::Warn,
                "register_all failed (installed builds register at setup; dev may need `start ruforge://focus`): {e}"
            );
        }
    }

    let handle = app.handle().clone();
    if let Ok(Some(urls)) = app.deep_link().get_current() {
        for url in urls {
            try_focus_from_url_str(&handle, url.as_str());
        }
    }

    app.deep_link().on_open_url(move |event| {
        for url in event.urls() {
            try_focus_from_url_str(&handle, url.as_str());
        }
    });

    Ok(())
}

/// Undoes what an earlier debug run registered before debug builds stopped registering: the
/// per-user `ruforge-handler.desktop` (shared with release builds, it is named after the binary)
/// and its mimeapps default, but only while they still point at this debug binary. Runs before the
/// dev server check, since a launch through that stale handler is the one that finds no server.
#[cfg(target_os = "linux")]
pub(crate) fn release_debug_handler(app: &tauri::App) {
    use tauri_plugin_deep_link::DeepLinkExt;

    if !cfg!(debug_assertions) {
        return;
    }
    let (Ok(exe), Ok(data)) = (tauri::utils::platform::current_exe(), app.path().data_dir()) else {
        return;
    };
    let Some(name) = exe.file_name() else { return };
    let dir = data.join("applications");
    let entry = dir.join(format!("{}-handler.desktop", name.to_string_lossy()));
    let Ok(text) = std::fs::read_to_string(&entry) else { return };
    if !handler_execs(&text, &exe) {
        return;
    }
    let _ = app.deep_link().unregister("ruforge");
    if std::fs::remove_file(&entry).is_ok() {
        let mut cmd = std::process::Command::new("update-desktop-database");
        let _ = crate::no_console::HostEnv::host_env(&mut cmd).arg(&dir).status();
    }
}

#[cfg(any(target_os = "linux", test))]
fn handler_execs(desktop_entry: &str, exe: &std::path::Path) -> bool {
    let quoted = format!("\"{}\"", exe.to_string_lossy());
    desktop_entry
        .lines()
        .filter_map(|line| line.trim().strip_prefix("Exec="))
        .any(|exec| exec.trim_start().starts_with(&quoted))
}

#[cfg(test)]
mod tests {
    use super::{handler_execs, is_focus_only_url};

    #[test]
    fn handler_match_is_exact_binary() {
        let exe = std::path::Path::new("/repo/src-tauri/target/debug/ruforge");
        let entry = "[Desktop Entry]\nName=RuForge\nExec=\"/repo/src-tauri/target/debug/ruforge\" %u\n";
        assert!(handler_execs(entry, exe));
        let release = "[Desktop Entry]\nExec=\"/usr/bin/ruforge\" %u\n";
        assert!(!handler_execs(release, exe));
        let other_tree = "[Desktop Entry]\nExec=\"/repo/src-tauri/target/debug/ruforge-old\" %u\n";
        assert!(!handler_execs(other_tree, exe));
    }

    #[test]
    fn accepts_focus_route_only() {
        assert!(is_focus_only_url("ruforge://focus"));
        assert!(is_focus_only_url("  ruforge://focus  "));
        assert!(is_focus_only_url("RuForge://FOCUS"));
        assert!(is_focus_only_url("ruforge://focus/"));
    }

    #[test]
    fn rejects_non_focus_routes() {
        assert!(!is_focus_only_url("ruforge://focus/extra"));
        assert!(!is_focus_only_url("ruforge://focus?x=1"));
        assert!(!is_focus_only_url("ruforge://focus#x"));
        assert!(!is_focus_only_url("ruforge://download"));
        assert!(!is_focus_only_url("https://example.com"));
    }
}
