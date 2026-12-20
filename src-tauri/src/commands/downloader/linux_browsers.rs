//! Where Chromium-family browsers and LibreWolf keep their profiles on Linux, so yt-dlp's
//! readers reach native, Flatpak and Snap installs alike.

use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

use super::{cookie_browser_label, zen_profiles};

struct ChromiumBrowser {
    id: &'static str,
    ytdlp: &'static str,
    /// Relative to `$XDG_CONFIG_HOME`.
    native: &'static str,
    /// Relative to home: Flatpak and Snap sandboxes, which yt-dlp never searches on its own.
    sandboxed: &'static [&'static str],
}

// `google-chrome`, not `chrome`: a saved `chrome` is the legacy no-cookies value everywhere.
const CHROMIUM_BROWSERS: &[ChromiumBrowser] = &[
    ChromiumBrowser {
        id: "google-chrome",
        ytdlp: "chrome",
        native: "google-chrome",
        sandboxed: &[".var/app/com.google.Chrome/config/google-chrome"],
    },
    ChromiumBrowser {
        id: "chromium",
        ytdlp: "chromium",
        native: "chromium",
        sandboxed: &[
            ".var/app/org.chromium.Chromium/config/chromium",
            "snap/chromium/common/chromium",
        ],
    },
    ChromiumBrowser {
        id: "brave",
        ytdlp: "brave",
        native: "BraveSoftware/Brave-Browser",
        sandboxed: &[".var/app/com.brave.Browser/config/BraveSoftware/Brave-Browser"],
    },
    ChromiumBrowser {
        id: "edge",
        ytdlp: "edge",
        native: "microsoft-edge",
        sandboxed: &[".var/app/com.microsoft.Edge/config/microsoft-edge"],
    },
    ChromiumBrowser {
        id: "vivaldi",
        ytdlp: "vivaldi",
        native: "vivaldi",
        sandboxed: &[".var/app/com.vivaldi.Vivaldi/config/vivaldi"],
    },
    ChromiumBrowser {
        id: "opera",
        ytdlp: "opera",
        native: "opera",
        sandboxed: &[".var/app/com.opera.Opera/config/opera"],
    },
];

const LIBREWOLF: &str = "librewolf";
const LIBREWOLF_ROOTS: &[&str] = &[".librewolf", ".var/app/io.gitlab.librewolf-community/.librewolf"];

/// `None` when `id` is not a Linux browser source, so the caller keeps matching.
pub(super) fn cookie_arg(app: &AppHandle, id: &str) -> Option<Result<String, String>> {
    if id != LIBREWOLF && !CHROMIUM_BROWSERS.iter().any(|b| b.id == id) {
        return None;
    }
    let home = match app.path().home_dir() {
        Ok(home) => home,
        Err(e) => return Some(Err(e.to_string())),
    };
    let xdg_config = std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute());
    resolve(&home, xdg_config.as_deref(), id)
}

/// Always passes the folder found, even for a native install: media_engine drops a bare `chrome`
/// label as the legacy no-cookies value, and yt-dlp searches that same folder on its own anyway.
fn resolve(home: &Path, xdg_config: Option<&Path>, id: &str) -> Option<Result<String, String>> {
    let found = if id == LIBREWOLF {
        librewolf_root(home).map(|root| format!("firefox:{}", root.to_string_lossy()))
    } else {
        let browser = CHROMIUM_BROWSERS.iter().find(|b| b.id == id)?;
        chromium_dir(browser, home, xdg_config)
            .map(|dir| format!("{}:{}", browser.ytdlp, dir.to_string_lossy()))
    };
    Some(found.ok_or_else(|| {
        let label = cookie_browser_label(id);
        format!("Could not find a {label} profile. Open {label} and sign in once, or pick another cookie source.")
    }))
}

fn chromium_dir(browser: &ChromiumBrowser, home: &Path, xdg_config: Option<&Path>) -> Option<PathBuf> {
    let config = xdg_config
        .map(Path::to_path_buf)
        .unwrap_or_else(|| home.join(".config"));
    std::iter::once(config.join(browser.native))
        .chain(browser.sandboxed.iter().map(|rel| home.join(rel)))
        .find(|dir| dir.is_dir())
}

fn librewolf_root(home: &Path) -> Option<PathBuf> {
    let root = zen_profiles::pick_newest_root(LIBREWOLF_ROOTS.iter().map(|rel| home.join(rel)).collect());
    zen_profiles::has_cookies(&root).then_some(root)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_home(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("ruforge-browsers-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    fn arg(home: &Path, xdg: Option<&Path>, id: &str) -> Result<String, String> {
        resolve(home, xdg, id).expect("known browser")
    }

    #[test]
    fn unknown_ids_fall_through() {
        assert!(resolve(Path::new("/nowhere"), None, "firefox").is_none());
        assert!(resolve(Path::new("/nowhere"), None, "chrome").is_none());
    }

    #[test]
    fn missing_install_says_which_browser() {
        let home = temp_home("missing");
        let err = arg(&home, None, "google-chrome").unwrap_err();
        assert!(err.contains("Google Chrome"), "{err}");
        assert!(arg(&home, None, LIBREWOLF).unwrap_err().contains("LibreWolf"));
        let _ = std::fs::remove_dir_all(&home);
    }

    #[test]
    fn native_wins_over_flatpak() {
        let home = temp_home("native");
        let native = home.join(".config/BraveSoftware/Brave-Browser");
        let flatpak = home.join(".var/app/com.brave.Browser/config/BraveSoftware/Brave-Browser");
        std::fs::create_dir_all(&flatpak).unwrap();
        assert_eq!(arg(&home, None, "brave").unwrap(), format!("brave:{}", flatpak.display()));
        std::fs::create_dir_all(&native).unwrap();
        assert_eq!(arg(&home, None, "brave").unwrap(), format!("brave:{}", native.display()));
        let _ = std::fs::remove_dir_all(&home);
    }

    #[test]
    fn xdg_config_and_snap_are_searched() {
        let home = temp_home("xdg");
        let xdg = home.join("cfg");
        std::fs::create_dir_all(xdg.join("google-chrome")).unwrap();
        assert_eq!(
            arg(&home, Some(&xdg), "google-chrome").unwrap(),
            format!("chrome:{}", xdg.join("google-chrome").display())
        );
        let snap = home.join("snap/chromium/common/chromium");
        std::fs::create_dir_all(&snap).unwrap();
        assert_eq!(arg(&home, None, "chromium").unwrap(), format!("chromium:{}", snap.display()));
        let _ = std::fs::remove_dir_all(&home);
    }

    #[test]
    fn librewolf_uses_the_root_with_cookies() {
        let home = temp_home("librewolf");
        // A native root without a profile must not hide the Flatpak one that has cookies.
        std::fs::create_dir_all(home.join(".librewolf")).unwrap();
        let root = home.join(".var/app/io.gitlab.librewolf-community/.librewolf");
        let profile = root.join("abc.default-default");
        std::fs::create_dir_all(&profile).unwrap();
        std::fs::write(profile.join("cookies.sqlite"), b"").unwrap();
        assert_eq!(arg(&home, None, LIBREWOLF).unwrap(), format!("firefox:{}", root.display()));
        let _ = std::fs::remove_dir_all(&home);
    }
}
