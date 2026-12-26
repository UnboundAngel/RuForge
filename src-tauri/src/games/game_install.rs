//! Finds the install folders of a game so detection can match any exe under them. Sources are the
//! folder of the exe the user picked, Steam's library manifests, and Epic's launcher manifests.

use std::path::{Path, PathBuf};

use crate::games::game_folder::{game_root_for_exe, vdf_library_paths, vdf_value};
use crate::games::game_library::{install_dir_ok, plain_dir_name};
use crate::games::game_match::normalize_folder;

/// Store manifests are a few KB; a bigger file is not one and is never read into memory.
pub(crate) const MAX_MANIFEST_BYTES: u64 = 4 * 1024 * 1024;

pub(crate) fn read_capped(path: &Path) -> Option<String> {
    read_capped_to(path, MAX_MANIFEST_BYTES)
}

pub(crate) fn read_capped_to(path: &Path, max: u64) -> Option<String> {
    use std::io::Read;
    let file = std::fs::File::open(path).ok()?;
    if !file.metadata().ok()?.is_file() {
        return None;
    }
    let mut text = String::new();
    file.take(max + 1).read_to_string(&mut text).ok()?;
    (text.len() as u64 <= max).then_some(text)
}

/// `path` when it passes `install_dir_ok` both as written and after links are resolved, so neither
/// a manifest value nor a junction can point the scan at a network share, the profile or Windows.
/// The written form is checked first because resolving a network path already contacts the server.
pub(crate) fn safe_install_dir(path: &Path) -> Option<PathBuf> {
    let written = path.to_string_lossy();
    if !install_dir_ok(&written) {
        return None;
    }
    let real = canonical(path)?;
    (install_dir_ok(&real) && Path::new(&real).is_dir()).then(|| path.to_path_buf())
}

#[cfg(windows)]
fn steam_root() -> Option<PathBuf> {
    use windows::core::w;
    use windows::Win32::Foundation::ERROR_SUCCESS;
    use windows::Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_SZ};

    let mut buf = [0u16; 520];
    let mut size = (buf.len() * 2) as u32;
    let status = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            w!("Software\\Valve\\Steam"),
            w!("SteamPath"),
            RRF_RT_REG_SZ,
            None,
            Some(buf.as_mut_ptr() as *mut std::ffi::c_void),
            Some(&mut size),
        )
    };
    if status != ERROR_SUCCESS {
        return None;
    }
    let len = (size as usize / 2).saturating_sub(1).min(buf.len());
    Some(PathBuf::from(String::from_utf16_lossy(&buf[..len])))
}

#[cfg(windows)]
pub(crate) fn steam_roots() -> Vec<PathBuf> {
    steam_root().into_iter().collect()
}

#[cfg(target_os = "linux")]
pub(crate) fn steam_roots() -> Vec<PathBuf> {
    crate::games::game_linux_paths::steam_roots()
}

#[cfg(not(any(windows, target_os = "linux")))]
pub(crate) fn steam_roots() -> Vec<PathBuf> {
    Vec::new()
}

pub(crate) fn steam_libraries() -> Vec<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    for root in steam_roots() {
        let vdf = read_capped(&root.join("steamapps").join("libraryfolders.vdf"));
        candidates.push(root);
        if let Some(text) = vdf {
            candidates.extend(vdf_library_paths(&text).into_iter().map(PathBuf::from));
        }
    }
    // The vdf lists the main install again, often with other slashes or casing.
    let mut libs: Vec<PathBuf> = Vec::new();
    for lib in candidates {
        let key = normalize_folder(&lib.to_string_lossy());
        if safe_install_dir(&lib).is_some() && !libs.iter().any(|l| normalize_folder(&l.to_string_lossy()) == key) {
            libs.push(lib);
        }
    }
    libs
}

/// Searches every library, since games move between drives.
fn steam_install_dir(app_id: u32) -> Option<PathBuf> {
    for lib in steam_libraries() {
        let apps = lib.join("steamapps");
        let Some(manifest) = read_capped(&apps.join(format!("appmanifest_{app_id}.acf"))) else {
            continue;
        };
        let Some(dir) = vdf_value(&manifest, "installdir").filter(|d| plain_dir_name(d)) else {
            continue;
        };
        if let Some(path) = safe_install_dir(&apps.join("common").join(dir.trim())) {
            return Some(path);
        }
    }
    None
}

fn squash(s: &str) -> String {
    s.chars()
        .filter(|c| c.is_alphanumeric())
        .flat_map(char::to_lowercase)
        .collect()
}

/// Matched on the exact display name only: a wrong guess here would put a folder on the wrong game.
fn epic_install_dir(name: &str) -> Option<PathBuf> {
    let want = squash(name);
    if want.is_empty() {
        return None;
    }
    let base = std::env::var_os("ProgramData")?;
    let dir = Path::new(&base).join("Epic\\EpicGamesLauncher\\Data\\Manifests");
    for entry in std::fs::read_dir(dir).ok()?.flatten() {
        if entry.path().extension().and_then(|e| e.to_str()) != Some("item") {
            continue;
        }
        let Some(text) = read_capped(&entry.path()) else {
            continue;
        };
        let Ok(json) = serde_json::from_str::<serde_json::Value>(&text) else {
            continue;
        };
        let display = json.get("DisplayName").and_then(|v| v.as_str()).unwrap_or("");
        let location = json.get("InstallLocation").and_then(|v| v.as_str()).unwrap_or("");
        if squash(display) == want {
            if let Some(dir) = safe_install_dir(Path::new(location)) {
                return Some(dir);
            }
        }
    }
    None
}

/// Resolves junctions and symlinks, and drops the `\\?\` prefix `canonicalize` adds (`\\?\UNC\`
/// goes back to `\\`).
fn canonical(path: &Path) -> Option<String> {
    let real = std::fs::canonicalize(path).ok()?;
    let text = real.to_string_lossy();
    if let Some(rest) = text.strip_prefix("\\\\?\\UNC\\") {
        return Some(format!("\\\\{rest}"));
    }
    Some(text.strip_prefix("\\\\?\\").unwrap_or(&text).to_string())
}

/// Install folders for a game, best first. Empty when none is known; the exe name rule still applies.
#[tauri::command]
pub async fn game_install_resolve(
    name: String,
    steam_app_id: Option<u32>,
    exe_path: Option<String>,
) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || resolve_folders(&name, steam_app_id, exe_path.as_deref()))
        .await
        .map_err(|e| e.to_string())
}

pub(crate) fn resolve_folders(name: &str, steam_app_id: Option<u32>, exe_path: Option<&str>) -> Vec<String> {
    let mut found: Vec<PathBuf> = Vec::new();
    // The exe of a running process may sit on a share; the store sources below are vetted instead.
    if let Some(root) = exe_path.and_then(game_root_for_exe) {
        found.push(PathBuf::from(root));
    }
    if let Some(dir) = steam_app_id.and_then(steam_install_dir) {
        found.push(dir);
    }
    if let Some(dir) = epic_install_dir(name) {
        found.push(dir);
    }
    let mut out: Vec<String> = Vec::new();
    for path in found {
        // A mapped drive canonicalizes to its UNC target, but the running process reports the
        // drive letter, so the path as given has to stay a candidate too.
        let given = path.to_string_lossy().to_string();
        for text in canonical(&path).into_iter().chain(path.is_dir().then_some(given)) {
            let key = normalize_folder(&text);
            if !key.is_empty() && !out.iter().any(|o| normalize_folder(o) == key) {
                out.push(text);
            }
        }
    }
    out
}
