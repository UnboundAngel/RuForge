//! yt-dlp reads `--cookies FILE` and writes the cookie jar back to it on exit, creating it when
//! missing. A path that is not an existing cookies file would let the caller create or overwrite
//! an arbitrary file with server-set cookie text, and a UNC path makes Windows contact that host.

use std::path::{Component, Path, PathBuf};

fn is_unc_or_device(raw: &str) -> bool {
    let b = raw.as_bytes();
    b.len() >= 2 && (b[0] == b'\\' || b[0] == b'/') && (b[1] == b'\\' || b[1] == b'/')
}

fn is_local_absolute(raw: &str) -> bool {
    #[cfg(windows)]
    {
        let b = raw.as_bytes();
        b.len() >= 3 && b[0].is_ascii_alphabetic() && b[1] == b':' && (b[2] == b'\\' || b[2] == b'/')
    }
    #[cfg(not(windows))]
    {
        raw.starts_with('/') && !is_unc_or_device(raw)
    }
}

/// Lexical half of [`validate_cookie_file`]: absolute local path, no `..`, a `.txt` name, and off
/// Windows no hidden folder or file below home, where shell and ssh config live, since yt-dlp
/// rewrites the file on exit. The temp folder, where the Internal export lands, is exempt.
pub fn check_cookie_file_path(raw: &str) -> Result<PathBuf, String> {
    let home = if cfg!(windows) { None } else { std::env::var_os("HOME").map(PathBuf::from) };
    check_cookie_file_path_in(raw, home.as_deref(), &std::env::temp_dir())
}

fn check_cookie_file_path_in(raw: &str, home: Option<&Path>, export_dir: &Path) -> Result<PathBuf, String> {
    let raw = raw.trim();
    if raw.is_empty() || raw.contains('\0') {
        return Err("Cookie file path is empty".into());
    }
    if is_unc_or_device(raw) {
        return Err("Cookie files on network shares are not supported".into());
    }
    if !is_local_absolute(raw) {
        return Err("Cookie file path must be absolute".into());
    }
    let path = PathBuf::from(raw);
    if path.components().any(|c| matches!(c, Component::ParentDir)) {
        return Err("Cookie file path must not contain '..'".into());
    }
    if !path.extension().and_then(|e| e.to_str()).is_some_and(|ext| ext.eq_ignore_ascii_case("txt")) {
        return Err("Cookie file must be a .txt file".into());
    }
    let hidden_below_home = home
        .filter(|home| !home.as_os_str().is_empty() && !path.starts_with(export_dir))
        .and_then(|home| path.strip_prefix(home).ok())
        .is_some_and(|rel| rel.components().any(|c| c.as_os_str().to_string_lossy().starts_with('.')));
    if hidden_below_home {
        return Err("Cookie file must not be a hidden file or sit in a hidden folder".into());
    }
    Ok(path)
}

/// The cookie file must already exist as a regular file (not a folder, link or device).
pub fn validate_cookie_file(raw: &str) -> Result<PathBuf, String> {
    let path = check_cookie_file_path(raw)?;
    let meta = std::fs::symlink_metadata(Path::new(&path))
        .map_err(|_| format!("Cookie file not found: {}", path.display()))?;
    if !meta.file_type().is_file() {
        return Err(format!("Cookie file is not a regular file: {}", path.display()));
    }
    Ok(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn network_device_relative_and_parent_paths_are_rejected() {
        for raw in [
            "",
            "   ",
            r"\\192.0.2.10\share\cookies.txt",
            "//attacker/share/cookies.txt",
            r"\\?\C:\cookies.txt",
            r"\\.\pipe\x",
            "cookies.txt",
            "--exec=calc",
            "a\0b.txt",
        ] {
            assert!(check_cookie_file_path(raw).is_err(), "{raw:?}");
        }
        #[cfg(windows)]
        {
            assert!(check_cookie_file_path(r"C:relative\cookies.txt").is_err());
            assert!(check_cookie_file_path(r"C:\Users\x\..\..\Windows\cookies.txt").is_err());
        }
    }

    #[test]
    fn only_txt_names_pass() {
        let base = if cfg!(windows) { r"C:\Users\x\" } else { "/home/x/" };
        let check = |name: &str| check_cookie_file_path_in(&format!("{base}{name}"), None, Path::new("/nonexistent-tmp"));
        assert!(check("cookies.txt").is_ok());
        assert!(check("Cookies.TXT").is_ok());
        for bad in ["evil.bat", "x.exe", "startup.lnk", "a.dll", "cookies.txt.ps1", ".tmpAb12Cd", "cookies"] {
            assert!(check(bad).is_err(), "{bad}");
        }
    }

    #[test]
    #[cfg(not(windows))]
    fn hidden_paths_below_home_are_refused_outside_the_export_dir() {
        let home = Some(Path::new("/home/x"));
        let export = Path::new("/home/x/.cache/tmp");
        let check = |raw: &str| check_cookie_file_path_in(raw, home, export);
        assert!(check("/home/x/Downloads/cookies.txt").is_ok());
        assert!(check("/home/x/.bashrc.txt").is_err());
        assert!(check("/home/x/.ssh/known.txt").is_err());
        assert!(check("/home/x/Docs/.hidden/cookies.txt").is_err());
        assert!(check("/home/x/.cache/tmp/ruforge-cookies-ab.txt").is_ok());
        assert!(check("/srv/.shared/cookies.txt").is_ok());
        assert!(check_cookie_file_path_in("/home/x/.ssh/a.txt", None, export).is_ok());
    }

    #[test]
    fn file_must_exist_and_be_regular() {
        let dir = std::env::temp_dir().join(format!("rf-cookie-check-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let real = dir.join("cookies.txt");
        std::fs::write(&real, "# Netscape HTTP Cookie File\n").unwrap();
        assert!(validate_cookie_file(&real.to_string_lossy()).is_ok());
        assert!(validate_cookie_file(&dir.join("missing.txt").to_string_lossy()).is_err());
        let folder = dir.join("folder.txt");
        std::fs::create_dir_all(&folder).unwrap();
        assert!(validate_cookie_file(&folder.to_string_lossy()).is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
