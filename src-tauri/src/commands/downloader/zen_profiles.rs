//! Where Zen (a Firefox fork) keeps its profiles, so yt-dlp's Firefox reader can find cookies.sqlite.
//! The Linux root picking is shared with LibreWolf in `linux_browsers`.

use std::path::{Path, PathBuf};
use std::time::SystemTime;

use tauri::{AppHandle, Manager};

pub(super) fn has_cookies(profiles: &Path) -> bool {
    newest_cookies_mtime(profiles).is_some()
}

fn newest_cookies_mtime(profiles: &Path) -> Option<SystemTime> {
    std::fs::read_dir(profiles)
        .ok()?
        .flatten()
        .filter_map(|e| std::fs::metadata(e.path().join("cookies.sqlite")).ok())
        .filter(|m| m.is_file())
        .map(|m| m.modified().unwrap_or(std::time::UNIX_EPOCH))
        .max()
}

#[cfg(not(target_os = "linux"))]
pub(super) fn profiles_root(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .data_dir()
        .map_err(|e| e.to_string())?
        .join("zen")
        .join("Profiles"))
}

#[cfg(target_os = "linux")]
pub(super) fn profiles_root(app: &AppHandle) -> Result<PathBuf, String> {
    let home = app.path().home_dir().map_err(|e| e.to_string())?;
    let xdg = std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute());
    Ok(pick_newest_root(linux_roots(&home, xdg.as_deref())))
}

/// Zen on Linux keeps profiles straight under its root (no `Profiles` folder): native `~/.zen`,
/// the Flatpak sandbox copies (older builds used `.zen`, the Flathub build uses `zen`, newer ones
/// follow XDG inside the sandbox), and the XDG config folder newer Firefox-based builds move to.
#[cfg(target_os = "linux")]
fn linux_roots(home: &Path, xdg_config: Option<&Path>) -> Vec<PathBuf> {
    let config = xdg_config
        .map(Path::to_path_buf)
        .unwrap_or_else(|| home.join(".config"));
    let flatpak = home.join(".var").join("app").join("app.zen_browser.zen");
    vec![
        home.join(".zen"),
        flatpak.join(".zen"),
        flatpak.join("zen"),
        flatpak.join("config").join("zen"),
        config.join("zen"),
    ]
}

/// The root holding the most recently written cookies.sqlite is the install the user runs (Zen
/// or LibreWolf). With none, the first root comes back and the caller reports that no profile
/// was found.
#[cfg(target_os = "linux")]
pub(super) fn pick_newest_root(roots: Vec<PathBuf>) -> PathBuf {
    let newest = roots
        .iter()
        .filter_map(|r| newest_cookies_mtime(r).map(|t| (t, r)))
        .max_by_key(|(t, _)| *t)
        .map(|(_, r)| r.clone());
    newest.unwrap_or_else(|| roots[0].clone())
}

#[cfg(all(test, target_os = "linux"))]
mod tests {
    use super::*;

    #[test]
    fn linux_roots_cover_native_flatpak_and_xdg() {
        let home = Path::new("/home/me");
        assert_eq!(
            linux_roots(home, None),
            vec![
                PathBuf::from("/home/me/.zen"),
                PathBuf::from("/home/me/.var/app/app.zen_browser.zen/.zen"),
                PathBuf::from("/home/me/.var/app/app.zen_browser.zen/zen"),
                PathBuf::from("/home/me/.var/app/app.zen_browser.zen/config/zen"),
                PathBuf::from("/home/me/.config/zen"),
            ]
        );
        assert_eq!(
            linux_roots(home, Some(Path::new("/cfg")))[4],
            PathBuf::from("/cfg/zen")
        );
    }

    #[test]
    fn picks_the_root_with_a_profile() {
        let d = std::env::temp_dir().join(format!("ruforge-zen-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        let roots = linux_roots(&d, None);
        assert_eq!(pick_newest_root(roots.clone()), roots[0]);
        assert!(!has_cookies(&roots[0]));

        let profile = roots[1].join("abc123.Default (release)");
        std::fs::create_dir_all(&profile).unwrap();
        std::fs::write(profile.join("cookies.sqlite"), b"").unwrap();
        // A profile folder without cookies does not count.
        std::fs::create_dir_all(roots[0].join("empty.Default")).unwrap();
        assert_eq!(pick_newest_root(roots.clone()), roots[1]);
        assert!(has_cookies(&roots[1]));
        let _ = std::fs::remove_dir_all(&d);
    }
}
