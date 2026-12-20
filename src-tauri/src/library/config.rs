use std::collections::HashSet;

use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_store::StoreExt;

use super::types::{LibraryConfig, LibraryConfigPatch};
use crate::path_guard;

const STORE_FILE: &str = "library-config.json";
const KEY_CONFIG: &str = "config";

const WINDOWS_DEFAULT_OUTPUT: &str = "C:\\Downloads";
const WINDOWS_DEFAULT_INTERNAL: &str = "C:\\RuForge\\Media";

/// Same normalization the old frontend `normalizeScanDirKey` used: case-insensitive,
/// slash-normalized, no trailing slash. Kept identical so migrated dedupe behavior
/// does not change for existing installs.
pub fn normalize_key(dir: &str) -> String {
    let s = dir.trim().replace('\\', "/").trim_end_matches('/').to_string();
    // Only Windows paths are case-insensitive; on Linux /home/u/Music and /home/u/music differ.
    if cfg!(windows) { s.to_lowercase() } else { s }
}

fn dedupe_extra_dirs(internal_vault: &str, dirs: Vec<String>) -> Vec<String> {
    let internal_key = normalize_key(internal_vault);
    let mut seen: HashSet<String> = HashSet::new();
    let mut out = Vec::new();
    for raw in dirs {
        let trimmed = raw.trim().to_string();
        if trimmed.is_empty() {
            continue;
        }
        let key = normalize_key(&trimmed);
        if key == internal_key {
            continue;
        }
        if !seen.insert(key) {
            continue;
        }
        out.push(trimmed);
    }
    out
}

/// Resolve platform default paths. Windows keeps the historical hardcoded factory
/// defaults; other platforms defer to the OS download/home dirs via Tauri's path
/// resolver (this is a first-run *default suggestion* for where downloads go, not
/// filesystem discovery of what already exists, so it does not violate the
/// "scanner.rs is the only ingestion layer" rule).
fn default_config(app: &AppHandle) -> LibraryConfig {
    if cfg!(windows) {
        return LibraryConfig {
            internal_vault: WINDOWS_DEFAULT_INTERNAL.to_string(),
            output_dir: WINDOWS_DEFAULT_OUTPUT.to_string(),
            save_to_internal: true,
            extra_scan_dirs: Vec::new(),
            legacy_import_done: false,
        };
    }

    let (output_dir, internal_vault) = unix_default_dirs(app);
    LibraryConfig {
        internal_vault,
        output_dir,
        save_to_internal: true,
        extra_scan_dirs: Vec::new(),
        legacy_import_done: false,
    }
}

/// Downloads folder and internal vault off Windows. `download_dir` is None whenever
/// `user-dirs.dirs` names no download folder (minimal installs, fresh profiles), and the old
/// fallback was the Windows factory path, which every later check refused as not absolute.
fn unix_default_dirs(app: &AppHandle) -> (String, String) {
    let path = app.path();
    let home = path.home_dir().ok();
    let data = path.app_data_dir().ok();
    let output = path
        .download_dir()
        .ok()
        .or_else(|| home.as_ref().map(|h| h.join("Downloads")))
        .or_else(|| data.as_ref().map(|d| d.join("Downloads")));
    let vault = home
        .as_ref()
        .map(|h| h.join("RuForge").join("Media"))
        .or_else(|| data.as_ref().map(|d| d.join("Media")));
    let text = |p: Option<std::path::PathBuf>| p.map(|p| p.to_string_lossy().to_string()).unwrap_or_default();
    (text(output), text(vault))
}

fn is_windows_drive_path(raw: &str) -> bool {
    let b = raw.trim().as_bytes();
    b.len() >= 3 && b[0].is_ascii_alphabetic() && b[1] == b':' && matches!(b[2], b'\\' | b'/')
}

/// Linux configs seeded before `unix_default_dirs` hold `C:\Downloads` / `C:\RuForge\Media`, which
/// no Linux check accepts. Only those Windows-shaped values are replaced; a real path stays.
fn repair_windows_defaults(app: &AppHandle, cfg: &mut LibraryConfig) -> bool {
    if cfg!(windows) || !(is_windows_drive_path(&cfg.output_dir) || is_windows_drive_path(&cfg.internal_vault)) {
        return false;
    }
    let (output, vault) = unix_default_dirs(app);
    if is_windows_drive_path(&cfg.output_dir) {
        cfg.output_dir = output;
    }
    if is_windows_drive_path(&cfg.internal_vault) {
        cfg.internal_vault = vault;
    }
    cfg.extra_scan_dirs.retain(|d| !is_windows_drive_path(d));
    true
}

/// Load persisted config, seeding platform defaults on first run. Rust is the sole
/// authority for this value; nothing outside `library::config` may write the
/// backing store file.
pub fn load_or_init(app: &AppHandle) -> Result<LibraryConfig, String> {
    let store = app.store(STORE_FILE).map_err(|e| e.to_string())?;
    if let Some(existing) = store.get(KEY_CONFIG) {
        if let Ok(mut cfg) = serde_json::from_value::<LibraryConfig>(existing) {
            // Folders saved before broad ones were refused keep working: dropping one on load
            // would silently move where an existing user's downloads land.
            if repair_windows_defaults(app, &mut cfg) {
                persist(app, &cfg)?;
            }
            return Ok(cfg);
        }
    }
    let cfg = default_config(app);
    persist(app, &cfg)?;
    Ok(cfg)
}

pub fn persist(app: &AppHandle, cfg: &LibraryConfig) -> Result<(), String> {
    let store = app.store(STORE_FILE).map_err(|e| e.to_string())?;
    let value = serde_json::to_value(cfg).map_err(|e| e.to_string())?;
    store.set(KEY_CONFIG, value);
    store.save().map_err(|e| e.to_string())
}

/// Apply a partial update. `extra_scan_dirs` is validated/deduped against the
/// (fixed) internal vault; the vault itself is never user-editable through this
/// path. Only folders the patch adds are checked, so a config that loaded keeps
/// saving. The one-shot legacy import drops refused folders instead of failing,
/// since a failed import would be retried and refused again on every start.
pub fn apply_patch(current: &LibraryConfig, patch: LibraryConfigPatch) -> Result<LibraryConfig, String> {
    let legacy_import = patch.mark_legacy_import_done == Some(true);
    let admit = |dir: &str| match path_guard::check_persisted_root(dir) {
        Ok(()) => Ok(true),
        Err(e) if legacy_import => {
            log::warn!("[library] legacy import skipped a folder: {e}");
            Ok(false)
        }
        Err(e) => Err(e),
    };
    let mut next = current.clone();
    if let Some(dir) = patch.output_dir {
        let trimmed = dir.trim().to_string();
        if !trimmed.is_empty() && trimmed != current.output_dir && admit(&trimmed)? {
            next.output_dir = trimmed;
        }
    }
    if let Some(save_internal) = patch.save_to_internal {
        next.save_to_internal = save_internal;
    }
    if let Some(dirs) = patch.extra_scan_dirs {
        let saved: HashSet<String> = current.extra_scan_dirs.iter().map(|d| normalize_key(d)).collect();
        let mut kept = Vec::with_capacity(dirs.len());
        for dir in dirs {
            if dir.trim().is_empty() || saved.contains(&normalize_key(&dir)) || admit(&dir)? {
                kept.push(dir);
            }
        }
        next.extra_scan_dirs = dedupe_extra_dirs(&next.internal_vault, kept);
    }
    if let Some(true) = patch.mark_legacy_import_done {
        next.legacy_import_done = true;
    }
    Ok(next)
}

/// The configured asset scope lists only the usual home and mount folders, so media in a library
/// folder elsewhere (`/data/Music`) would be refused by the asset handler and the media server.
pub fn allow_in_asset_scope<R: Runtime>(app: &AppHandle<R>, cfg: &LibraryConfig) {
    let scope = app.asset_protocol_scope();
    for root in effective_roots(cfg).iter().chain([&cfg.output_dir]) {
        let root = root.trim();
        // Adding a share resolves it, which blocks for the SMB timeout when its host is offline.
        if root.is_empty() || path_guard::is_unc_path(root) {
            continue;
        }
        // A broad folder saved before they were refused still loads, but must not open a whole
        // drive or the profile to every webview.
        if let Err(e) = path_guard::check_persisted_root(root) {
            log::warn!("[library] asset scope skipped {root}: {e}");
            continue;
        }
        if let Err(e) = scope.allow_directory(root, true) {
            log::warn!("[library] asset scope refused {root}: {e}");
        }
    }
}

/// Internal vault plus deduped extra scan roots, vault always first. Mirrors the
/// old frontend `galleryScanRoots(libraryScanDirs)` ordering exactly.
pub fn effective_roots(cfg: &LibraryConfig) -> Vec<String> {
    let mut roots = vec![cfg.internal_vault.clone()];
    roots.extend(dedupe_extra_dirs(&cfg.internal_vault, cfg.extra_scan_dirs.clone()));
    roots
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[cfg(not(windows))]
    fn dedupe_extra_dirs_keeps_case_distinct_dirs_on_case_sensitive_systems() {
        let out = dedupe_extra_dirs(
            "/home/u/RuForge/Media",
            vec!["/home/u/Music".into(), "/home/u/music/".into(), "/home/u/Music/".into(), "  ".into()],
        );
        assert_eq!(out, vec!["/home/u/Music".to_string(), "/home/u/music/".to_string()]);
    }

    #[cfg(not(windows))]
    fn cfg_with(extra: &[&str]) -> LibraryConfig {
        LibraryConfig {
            internal_vault: "/nonexistent-rf/RuForge/Media".into(),
            output_dir: "/nonexistent-rf/Downloads".into(),
            save_to_internal: true,
            extra_scan_dirs: extra.iter().map(|s| s.to_string()).collect(),
            legacy_import_done: true,
        }
    }

    #[test]
    fn windows_drive_paths_are_spotted_in_either_slash() {
        for raw in [r"C:\Downloads", "c:/RuForge/Media", r" D:\x "] {
            assert!(is_windows_drive_path(raw), "{raw}");
        }
        for raw in ["/home/u/Downloads", "C:", "C:relative", "", r"\\server\share"] {
            assert!(!is_windows_drive_path(raw), "{raw}");
        }
    }

    #[test]
    #[cfg(not(windows))]
    fn patches_refuse_broad_folders_but_keep_saved_ones() {
        let current = cfg_with(&["/etc"]);
        let dirs = |d: &[&str]| LibraryConfigPatch {
            extra_scan_dirs: Some(d.iter().map(|s| s.to_string()).collect()),
            ..Default::default()
        };
        assert!(apply_patch(&current, dirs(&["/"])).is_err());
        assert!(apply_patch(&current, dirs(&["/nonexistent-rf/Music", "/usr"])).is_err());
        let next = apply_patch(&current, dirs(&["/etc", "/nonexistent-rf/Music"])).unwrap();
        assert_eq!(next.extra_scan_dirs, ["/etc", "/nonexistent-rf/Music"]);
        let out = |d: &str| LibraryConfigPatch { output_dir: Some(d.into()), ..Default::default() };
        assert!(apply_patch(&current, out("/")).is_err());
        assert!(apply_patch(&current, out("/proc/self")).is_err());
        assert_eq!(apply_patch(&current, out("/nonexistent-rf/New")).unwrap().output_dir, "/nonexistent-rf/New");
    }

    #[test]
    #[cfg(not(windows))]
    fn legacy_import_drops_broad_folders_and_saved_ones_keep_saving() {
        let patch = LibraryConfigPatch {
            output_dir: Some("/".into()),
            extra_scan_dirs: Some(vec!["/".into(), "/nonexistent-rf/Music".into()]),
            mark_legacy_import_done: Some(true),
            ..Default::default()
        };
        let next = apply_patch(&cfg_with(&[]), patch).unwrap();
        assert_eq!(next.extra_scan_dirs, ["/nonexistent-rf/Music"]);
        assert_eq!(next.output_dir, "/nonexistent-rf/Downloads");

        let mut saved = cfg_with(&["/", "/nonexistent-rf/Music"]);
        saved.output_dir = "/".into();
        let unrelated = LibraryConfigPatch { save_to_internal: Some(true), ..Default::default() };
        let next = apply_patch(&saved, unrelated).unwrap();
        assert_eq!(next.output_dir, "/");
        let resent = LibraryConfigPatch {
            extra_scan_dirs: Some(vec!["/".into(), "/nonexistent-rf/Music".into()]),
            ..Default::default()
        };
        assert_eq!(apply_patch(&saved, resent).unwrap().extra_scan_dirs, ["/", "/nonexistent-rf/Music"]);
    }

    #[test]
    #[cfg(windows)]
    fn dedupe_extra_dirs_drops_vault_and_case_insensitive_duplicates() {
        let out = dedupe_extra_dirs(
            r"C:\RuForge\Media",
            vec![
                r"C:\RuForge\Media".to_string(),
                r"C:\Downloads".to_string(),
                r"c:\downloads\".to_string(),
                "  ".to_string(),
            ],
        );
        assert_eq!(out, vec![r"C:\Downloads".to_string()]);
    }
}
