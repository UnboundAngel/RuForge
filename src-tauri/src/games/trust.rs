//! Webview trust entries for the Games windows. `webview_trust` stays core-only and asks here
//! (behind `ruforge_games`) so a tree without Games has no glance labels or navigation rule.

use tauri::Url;

use crate::webview_trust::public_https;

/// Games windows that load RuForge's bundled frontend (asset protocol allowed).
/// `rf-overlay` loads the bundled app shell (`WebviewUrl::App`) so it needs asset-protocol trust.
/// It must never be added to the activity/stats IPC allowlist (`main` / `mini` / `music-mini` only).
pub const APP_WEBVIEW_LABELS: &[&str] = &["layout-editor", "glance-popout", "rf-overlay"];

/// The guide glance viewer: any public https site, so it gets its own rule instead of the YouTube allowlist.
pub const GLANCE_WEBVIEW_LABEL: &str = "guide-glance";

/// Child page webview inside the in-game glance pop-out window (`glance-popout`).
pub const GLANCE_POPOUT_PAGE_LABEL: &str = "glance-popout-page";

pub fn is_glance_webview(label: &str) -> bool {
    label == GLANCE_WEBVIEW_LABEL || label == GLANCE_POPOUT_PAGE_LABEL
}

/// Top-level navigations the glance viewer may make: public https on the default port, plus
/// `about:blank`. The app origin, local hosts, credentials in the URL and other schemes are refused.
pub fn is_allowed_glance_navigation(url: &Url) -> bool {
    match url.scheme() {
        "about" => matches!(url.path(), "blank" | "srcdoc"),
        "https" => public_https(url),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::webview_trust::{is_app_webview, is_remote_webview};

    #[test]
    fn glance_goes_anywhere_public_but_never_home() {
        let ok = |raw: &str| is_allowed_glance_navigation(&Url::parse(raw).unwrap());
        for raw in ["https://minecraft.wiki/w/Creeper", "https://www.chunkbase.com/apps/", "about:blank"] {
            assert!(ok(raw), "{raw}");
        }
        for raw in [
            "http://tauri.localhost/",
            "https://tauri.localhost/",
            "tauri://localhost/",
            "http://asset.localhost/x",
            "http://ipc.localhost/x",
            "http://minecraft.wiki/",
            "https://minecraft.wiki:8443/",
            "https://user@minecraft.wiki/",
            "https://:pw@minecraft.wiki/",
            "https://0.1.2.3/",
            "https://192.168.1.1/",
            "https://[::1]/",
            "file:///C:/Windows/win.ini",
            "data:text/html,hi",
            "javascript:alert(1)",
        ] {
            assert!(!ok(raw), "{raw}");
        }
        assert!(!is_app_webview(GLANCE_WEBVIEW_LABEL));
        assert!(!is_remote_webview(GLANCE_WEBVIEW_LABEL));
    }
}
