//! Path checks for commands that touch the filesystem on the frontend's behalf.
//!
//! Merely opening a UNC path (`\\host\share`) makes Windows contact that host and offer the user's
//! NTLM credentials, so these checks are lexical and run before any filesystem call. UNC paths are
//! only accepted when they sit under a UNC library root the user configured.

use std::path::{Component, Path, PathBuf};

/// Win32 device and NT namespace prefixes: `\\?\`, `\\.\`, `\??\`, in either slash direction.
pub fn is_device_path(raw: &str) -> bool {
    let b = raw.as_bytes();
    let sep = |c: u8| c == b'\\' || c == b'/';
    if b.len() >= 4 && sep(b[0]) && sep(b[1]) && (b[2] == b'?' || b[2] == b'.') && sep(b[3]) {
        return true;
    }
    b.len() >= 4 && sep(b[0]) && b[1] == b'?' && b[2] == b'?' && sep(b[3])
}

/// `\\server\share` or `//server/share` (device paths count too).
pub fn is_unc_path(raw: &str) -> bool {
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
        raw.starts_with('/')
    }
}

fn unc_key(raw: &str) -> String {
    let mut s = raw.replace('/', "\\").to_ascii_lowercase();
    while s.ends_with('\\') && s.len() > 2 {
        s.pop();
    }
    s
}

/// Lexical: `path` is `root` or below it, both UNC.
fn unc_under_root(path: &str, root: &str) -> bool {
    if !is_unc_path(root) || is_device_path(root) {
        return false;
    }
    let p = unc_key(path);
    let r = unc_key(root);
    p == r || p.strip_prefix(&r).is_some_and(|rest| rest.starts_with('\\'))
}

/// Accepts an absolute local path, or a UNC path under one of `roots`. Rejects device paths,
/// relative paths, `..` components and NUL bytes. Touches no filesystem.
pub fn check_path(raw: &str, roots: &[String]) -> Result<PathBuf, String> {
    if raw.is_empty() || raw.len() > 32_767 || raw.contains('\0') {
        return Err("Invalid path".into());
    }
    if is_device_path(raw) {
        return Err("Device paths are not allowed".into());
    }
    // POSIX leaves a leading `//` implementation defined; Linux has no UNC, so nothing should
    // send one and treating it as a share would only widen what a crafted root admits.
    if !cfg!(windows) && raw.starts_with("//") {
        return Err("Path must not start with '//'".into());
    }
    if cfg!(windows) && is_unc_path(raw) {
        if !roots.iter().any(|r| unc_under_root(raw, r.trim())) {
            return Err("Network paths outside the library are not allowed".into());
        }
    } else if !is_local_absolute(raw) {
        return Err("Path must be absolute".into());
    }
    let path = PathBuf::from(raw);
    if path.components().any(|c| matches!(c, Component::ParentDir)) {
        return Err("Path must not contain '..'".into());
    }
    Ok(path)
}

/// Canonical form of `path`, resolving the deepest existing ancestor when the leaf is already gone
/// (deleting a file that vanished still has to prove where it was).
fn canonicalize_lenient(path: &Path) -> Option<PathBuf> {
    let mut suffix: Vec<&std::ffi::OsStr> = Vec::new();
    let mut cur = path;
    loop {
        if let Ok(c) = cur.canonicalize() {
            let mut out = c;
            for part in suffix.iter().rev() {
                out.push(part);
            }
            return Some(out);
        }
        suffix.push(cur.file_name()?);
        cur = cur.parent()?;
    }
}

/// Library roots resolved once, for callers that check many paths in a row. Roots that fail
/// [`check_path`] themselves are dropped.
pub struct RootSet {
    raw: Vec<String>,
    canonical: Vec<PathBuf>,
}

impl RootSet {
    pub fn new(raw: Vec<String>) -> Self {
        let canonical = raw
            .iter()
            .map(|r| r.trim())
            .filter(|r| !r.is_empty() && check_path(r, &raw).is_ok())
            .filter_map(|r| Path::new(r).canonicalize().ok())
            .collect();
        Self { raw, canonical }
    }

    /// The checked path as given, and its canonical form (junctions and links resolved), which is
    /// what the containment check proved and what any later file check must look at.
    pub fn check(&self, raw: &str) -> Result<(PathBuf, PathBuf), String> {
        let path = check_path(raw, &self.raw)?;
        let canonical = canonicalize_lenient(&path).ok_or_else(|| "Path is not reachable".to_string())?;
        if !self.canonical.iter().any(|root| canonical.starts_with(root)) {
            return Err("Path is outside the library folders".into());
        }
        Ok((path, canonical))
    }
}

/// [`check_path`] plus containment: the canonical path (junctions resolved) must be inside one of
/// `roots`. Roots that fail [`check_path`] themselves are ignored.
pub fn check_path_within_roots(raw: &str, roots: &[String]) -> Result<PathBuf, String> {
    RootSet::new(roots.to_vec()).check(raw).map(|(path, _)| path)
}

/// Folders that must never become a library root or the download folder: delete, move and the
/// paired-device server would then reach far more than the user meant (a drive, the profile, temp,
/// system or app data folders). `canonical` must already be resolved.
pub fn is_broad_root(canonical: &Path) -> bool {
    if canonical.parent().is_none() {
        return true;
    }
    #[cfg(windows)]
    {
        is_broad_windows(canonical)
    }
    #[cfg(not(windows))]
    {
        UnixDirs::from_lookup(|name| std::env::var_os(name), std::env::temp_dir()).is_broad(canonical)
    }
}

#[cfg(windows)]
fn is_broad_windows(canonical: &Path) -> bool {
    let env_dir = |name: &str| std::env::var_os(name).map(PathBuf::from).and_then(|p| p.canonicalize().ok());
    if ["USERPROFILE", "HOME"].into_iter().filter_map(env_dir).any(|home| canonical == home) {
        return true;
    }
    let mut under: Vec<PathBuf> = ["SystemRoot", "ProgramFiles", "ProgramFiles(x86)", "ProgramData", "APPDATA", "LOCALAPPDATA"]
        .into_iter()
        .filter_map(env_dir)
        .collect();
    under.extend(std::env::temp_dir().canonicalize().ok());
    under.iter().any(|d| canonical.starts_with(d))
}

#[cfg(not(windows))]
const UNIX_SYSTEM_DIRS: &[&str] = &[
    "/proc", "/sys", "/dev", "/etc", "/usr", "/var", "/boot", "/opt", "/srv", "/snap", "/tmp", "/bin", "/sbin", "/lib",
    "/lib64",
];

/// The per-user folders [`is_broad_root`] judges against, read through `var` so tests need no
/// real environment.
#[cfg(not(windows))]
struct UnixDirs {
    home: Option<PathBuf>,
    user: Option<String>,
    /// Temp, the XDG config, cache, data and state homes, `~/snap` and `~/.var`.
    private: Vec<PathBuf>,
}

#[cfg(not(windows))]
impl UnixDirs {
    fn from_lookup(var: impl Fn(&str) -> Option<std::ffi::OsString>, temp: PathBuf) -> Self {
        let canon = |p: PathBuf| p.canonicalize().unwrap_or(p);
        let absolute = |name: &str| var(name).map(PathBuf::from).filter(|p| p.is_absolute());
        let home = absolute("HOME").map(canon);
        let user = var("USER")
            .and_then(|u| u.into_string().ok())
            .filter(|u| !u.is_empty() && !u.contains('/'))
            .or_else(|| home.as_ref()?.file_name()?.to_str().map(str::to_string));
        let mut private = vec![canon(temp)];
        for (name, default) in [
            ("XDG_CONFIG_HOME", ".config"),
            ("XDG_CACHE_HOME", ".cache"),
            ("XDG_DATA_HOME", ".local/share"),
            ("XDG_STATE_HOME", ".local/state"),
        ] {
            private.extend(absolute(name).or_else(|| home.as_ref().map(|h| h.join(default))).map(canon));
        }
        if let Some(home) = &home {
            private.extend([home.join("snap"), home.join(".var")].map(canon));
        }
        Self { home, user, private }
    }

    fn is_broad(&self, canonical: &Path) -> bool {
        if canonical.parent().is_none() || self.private.iter().any(|d| canonical.starts_with(d)) {
            return true;
        }
        if let Some(home) = &self.home {
            // Home can sit inside a system tree (`/var/home` on Fedora Atomic), so below it only
            // the hidden folder rule applies.
            if let Ok(rel) = canonical.strip_prefix(home) {
                return rel.as_os_str().is_empty()
                    || rel.components().any(|c| c.as_os_str().to_string_lossy().starts_with('.'));
            }
        }
        let parts: Vec<String> = canonical.components().skip(1).map(|c| c.as_os_str().to_string_lossy().into_owned()).collect();
        let parts: Vec<&str> = parts.iter().map(String::as_str).collect();
        let user = self.user.as_deref();
        match parts.as_slice() {
            ["home"] | ["media"] | ["mnt"] => true,
            ["media", u] if Some(*u) == user => true,
            // Removable drives mount at /run/media/<user>/<label>; the rest of /run is runtime state.
            ["run", "media", u, _, ..] if Some(*u) == user => false,
            ["run", ..] => true,
            _ => UNIX_SYSTEM_DIRS.iter().any(|d| canonical.starts_with(d)),
        }
    }
}

/// A folder about to be saved as a library root or the download folder: [`check_path`] (a UNC
/// folder stands as its own root), then refused when it resolves to a [`is_broad_root`] folder. A
/// folder that cannot be resolved at all (an unplugged drive) is judged as written.
pub fn check_persisted_root(raw: &str) -> Result<(), String> {
    let raw = raw.trim();
    let path = check_path(raw, &[raw.to_string()])?;
    // Resolving a share whose host is offline blocks for the SMB timeout, and this runs at startup.
    let canonical = if is_unc_path(raw) { None } else { canonicalize_lenient(&path) }.unwrap_or(path);
    if is_broad_root(&canonical) {
        return Err(format!(
            "\"{raw}\" cannot be a library folder: whole drives, your home folder, and temp, system or app data folders are not allowed"
        ));
    }
    Ok(())
}

pub fn truncate_on_char_boundary(s: &str, max_bytes: usize) -> &str {
    if s.len() <= max_bytes {
        return s;
    }
    let mut end = max_bytes;
    while !s.is_char_boundary(end) {
        end -= 1;
    }
    &s[..end]
}

/// `CON`, `NUL`, `COM1` and friends open a device on Windows, with or without an extension.
pub fn is_windows_reserved_name(name: &str) -> bool {
    let base = name.split('.').next().unwrap_or("").trim_end().to_ascii_uppercase();
    let b = base.as_bytes();
    matches!(base.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (b.len() == 4
            && (base.starts_with("COM") || base.starts_with("LPT"))
            && (b'1'..=b'9').contains(&b[3]))
}

/// One path segment from untrusted text (playlist or video titles): no separators, never `.` or
/// `..`, never a device name, at most `max_bytes` long without splitting a character.
pub fn sanitize_folder_name(raw: &str, max_bytes: usize, fallback: &str) -> String {
    let s: String = raw
        .trim()
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            c if c.is_control() => ' ',
            c => c,
        })
        .collect();
    let s = s.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut s = truncate_on_char_boundary(&s, max_bytes).trim_end().to_string();
    // Windows drops trailing dots and spaces, so "." and ".." would name the parent folder.
    while s.ends_with('.') || s.ends_with(' ') {
        s.pop();
    }
    // A leading dot makes a hidden folder on Linux, which the gallery scan and export skip.
    // Windows has no such rule, and stripping it there would rename folders users already have.
    let mut s = if cfg!(windows) {
        s.trim_start_matches(' ').to_string()
    } else {
        s.trim_start_matches(['.', ' ']).to_string()
    };
    if s.is_empty() {
        return fallback.to_string();
    }
    if is_windows_reserved_name(&s) {
        s.insert(0, '_');
    }
    s
}

#[cfg(test)]
mod tests {
    use super::*;

    fn none() -> Vec<String> {
        Vec::new()
    }

    fn folder(raw: &str) -> String {
        sanitize_folder_name(raw, 120, "playlist")
    }

    #[test]
    fn folder_names_cannot_name_the_parent_or_a_device() {
        assert_eq!(folder(".."), "playlist");
        assert_eq!(folder("."), "playlist");
        assert_eq!(folder(" . . "), "playlist");
        assert_eq!(folder("../../Windows"), "_.._Windows");
        assert_eq!(folder(r"a\b/c"), "a_b_c");
        assert_eq!(folder("Mix..."), "Mix");
        assert_eq!(folder("CON"), "_CON");
        assert_eq!(folder("nul.txt"), "_nul.txt");
        assert_eq!(folder("COM1"), "_COM1");
        assert_eq!(folder("COM0"), "COM0");
        assert_eq!(folder("Console"), "Console");
        assert_eq!(folder("   "), "playlist");
        assert_eq!(folder("tab\there"), "tab here");
    }

    #[test]
    fn folder_names_truncate_on_a_char_boundary() {
        let title = format!("a{}", "é".repeat(60));
        assert_eq!(title.len(), 121);
        let out = folder(&title);
        assert!(out.len() <= 120);
        assert!(out.starts_with('a') && out.ends_with('é'));
        assert_eq!(folder(&"🎵".repeat(40)).chars().count(), 30);
        assert_eq!(truncate_on_char_boundary("abc", 10), "abc");
        assert_eq!(truncate_on_char_boundary("aé", 2), "a");
        assert_eq!(truncate_on_char_boundary("é", 1), "");
    }

    #[test]
    fn device_prefixes_are_rejected_in_both_slash_directions() {
        for raw in [r"\\?\C:\x.mp4", r"\\.\PhysicalDrive0", r"\??\C:\x", "//?/C:/x", "//./pipe/x", r"\\?\UNC\h\s\x"] {
            assert!(is_device_path(raw), "{raw}");
            assert!(check_path(raw, &none()).is_err(), "{raw}");
        }
        assert!(!is_device_path(r"C:\x"));
        assert!(!is_device_path(r"\\server\share\x"));
    }

    #[test]
    fn unc_is_rejected_unless_under_a_unc_root() {
        let roots = vec![r"\\nas\media\RuForge".to_string()];
        assert!(check_path(r"\\192.0.2.10\s\Videos\x\x.mp4", &none()).is_err());
        assert!(check_path("//attacker/share/x.mp4", &none()).is_err());
        assert!(check_path(r"\\192.0.2.10\s\x.mp4", &roots).is_err());
        assert!(check_path(r"\\nas\media\RuForgeEvil\a.mp4", &roots).is_err());
        assert!(check_path("//nas/media/RuForge/../other/a.mp4", &roots).is_err());
        // A backslash separates components only on Windows.
        #[cfg(windows)]
        {
            assert!(check_path(r"\\nas\media\RuForge\..\other\a.mp4", &roots).is_err());
            assert!(check_path(r"\\NAS\Media\RuForge\Videos\a.mp4", &roots).is_ok());
            assert!(check_path("//nas/media/RuForge/Videos/a.mp4", &roots).is_ok());
        }
    }

    #[test]
    #[cfg(not(windows))]
    fn a_leading_double_slash_is_never_a_share_off_windows() {
        let roots = vec!["//nas/media".to_string()];
        assert!(check_path("//nas/media/a.mp4", &roots).is_err());
        assert!(check_path(r"\\nas\media\a.mp4", &roots).is_err());
        assert!(check_path_within_roots("//tmp/a.mp4", &["/tmp".to_string()]).is_err());
        assert!(check_path("/media/me/a.mp4", &none()).is_ok());
    }

    #[cfg(not(windows))]
    fn unix_dirs(env: &[(&str, &str)]) -> UnixDirs {
        let env: std::collections::HashMap<String, std::ffi::OsString> =
            env.iter().map(|(k, v)| (k.to_string(), v.into())).collect();
        UnixDirs::from_lookup(|name| env.get(name).cloned(), PathBuf::from("/nonexistent-rf-tmp"))
    }

    #[test]
    #[cfg(not(windows))]
    fn linux_broad_roots_cover_drives_home_system_and_app_data() {
        let dirs = unix_dirs(&[("HOME", "/nonexistent-rf-home/u"), ("USER", "u")]);
        let broad = |p: &str| dirs.is_broad(Path::new(p));
        for p in [
            "/",
            "/home",
            "/media",
            "/mnt",
            "/media/u",
            "/run",
            "/run/media",
            "/run/media/u",
            "/run/user/1000/doc",
            "/run/media/other/USB",
            "/proc/1",
            "/etc",
            "/usr/share/sounds",
            "/var/lib",
            "/boot",
            "/opt/app",
            "/srv/www",
            "/snap/bin",
            "/tmp/x",
            "/nonexistent-rf-tmp/drag",
            "/nonexistent-rf-home/u",
            "/nonexistent-rf-home/u/.config/RuForge",
            "/nonexistent-rf-home/u/.cache",
            "/nonexistent-rf-home/u/.local/share/Steam",
            "/nonexistent-rf-home/u/.local/state",
            "/nonexistent-rf-home/u/snap/firefox",
            "/nonexistent-rf-home/u/.var/app/x",
            "/nonexistent-rf-home/u/Music/.hidden/a",
        ] {
            assert!(broad(p), "{p}");
        }
        for p in [
            "/nonexistent-rf-home/u/Music",
            "/nonexistent-rf-home/u/Downloads/RuForge",
            "/run/media/u/USB",
            "/run/media/u/USB/Music",
            "/media/u/USB",
            "/media/usbdrive",
            "/mnt/data",
            "/data/Music",
            "/home/other/Music",
        ] {
            assert!(!broad(p), "{p}");
        }
    }

    #[test]
    #[cfg(not(windows))]
    fn linux_broad_roots_follow_xdg_overrides_and_homes_under_var() {
        let dirs = unix_dirs(&[
            ("HOME", "/var/home/u"),
            ("XDG_CONFIG_HOME", "/data/cfg"),
            ("XDG_CACHE_HOME", "relative/ignored"),
        ]);
        assert!(dirs.is_broad(Path::new("/data/cfg/app")));
        assert!(dirs.is_broad(Path::new("/var/home/u/.cache")));
        assert!(dirs.is_broad(Path::new("/var/home/u")));
        assert!(!dirs.is_broad(Path::new("/var/home/u/Music")));
        assert!(!dirs.is_broad(Path::new("/data/Music")));
        assert!(dirs.is_broad(Path::new("/var/lib/x")));
        // USER unset falls back to the home folder's name.
        assert!(dirs.is_broad(Path::new("/media/u")));
        assert!(!dirs.is_broad(Path::new("/run/media/u/USB")));
    }

    #[test]
    #[cfg(not(windows))]
    fn persisted_roots_refuse_broad_folders_and_keep_ordinary_ones() {
        assert!(check_persisted_root("/").is_err());
        assert!(check_persisted_root("/etc").is_err());
        assert!(check_persisted_root("relative/Music").is_err());
        assert!(check_persisted_root("//nas/share").is_err());
        assert!(check_persisted_root(&std::env::temp_dir().join("rf-x").to_string_lossy()).is_err());
        assert!(check_persisted_root("/nonexistent-rf-root/Music").is_ok());
    }

    #[test]
    fn device_roots_never_authorize_anything() {
        let roots = vec![r"\\?\UNC\nas\media".to_string()];
        assert!(check_path(r"\\?\UNC\nas\media\a.mp4", &roots).is_err());
    }

    #[test]
    fn relative_parent_and_nul_paths_are_rejected() {
        assert!(check_path("", &none()).is_err());
        assert!(check_path("Videos\\a.mp4", &none()).is_err());
        assert!(check_path("--exec=calc", &none()).is_err());
        assert!(check_path("a\0b", &none()).is_err());
        #[cfg(windows)]
        {
            assert!(check_path(r"C:relative\a.mp4", &none()).is_err());
            assert!(check_path(r"\rooted\a.mp4", &none()).is_err());
            assert!(check_path(r"C:\Media\..\Windows\a.mp4", &none()).is_err());
            assert!(check_path(r"C:\Media\Videos\a.mp4", &none()).is_ok());
            assert!(check_path("D:/Media/a.mp4", &none()).is_ok());
        }
        #[cfg(not(windows))]
        {
            assert!(check_path("relative/a.mp4", &none()).is_err());
            assert!(check_path("../etc/passwd", &none()).is_err());
            assert!(check_path("/media/../etc/passwd", &none()).is_err());
            assert!(check_path("/media/me/Videos/a.mp4", &none()).is_ok());
            assert!(check_path("/", &none()).is_ok());
        }
    }

    #[test]
    fn containment_resolves_missing_leaves_and_rejects_siblings() {
        let base = std::env::temp_dir().join(format!("rf-path-guard-{}", std::process::id()));
        let root = base.join("Library");
        let sibling = base.join("LibraryEvil");
        std::fs::create_dir_all(root.join("Videos")).unwrap();
        std::fs::create_dir_all(&sibling).unwrap();
        let roots = vec![root.to_string_lossy().into_owned()];

        let inside = root.join("Videos").join("gone.mp4");
        assert!(check_path_within_roots(&inside.to_string_lossy(), &roots).is_ok());
        assert!(check_path_within_roots(&root.to_string_lossy(), &roots).is_ok());
        let outside = sibling.join("a.mp4");
        assert!(check_path_within_roots(&outside.to_string_lossy(), &roots).is_err());
        assert!(check_path_within_roots(&base.join("a.mp4").to_string_lossy(), &none()).is_err());

        let _ = std::fs::remove_dir_all(&base);
    }
}
