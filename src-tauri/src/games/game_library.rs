//! Pure logic for `game_installed.rs`: reading Steam app manifests and Epic launcher manifests,
//! dropping tools that are not games, and picking a game's main exe from its install folder. No
//! Win32, Tauri or disk access so the test harness can compile it.

use crate::games::game_folder::{vdf_value, UNSAFE_ROOT_NAMES};
use crate::games::game_match::is_helper_exe;

/// One game a store says is installed. `key` is stable per store entry (`steam:620`,
/// `epic:Fortnite`, `gog:1207658924`) so a game the user removed is not added back.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledGame {
    pub key: String,
    pub name: String,
    pub steam_app_id: Option<u32>,
    pub install_dir: String,
    pub exe_path: String,
}

/// Steam bit 4 is "fully installed"; manifests also exist for games mid-download or uninstalling.
const STEAM_FULLY_INSTALLED: u32 = 4;

/// Steam entries that install like games but are runtimes, tools or servers.
const STEAM_TOOL_IDS: [u32; 6] = [228980, 1070560, 1391110, 1628350, 250820, 1493710];
const STEAM_TOOL_WORDS: [&str; 9] = [
    "redistributable",
    "steamworks",
    "proton",
    "steam linux runtime",
    "steamvr",
    "dedicated server",
    " sdk",
    "soundtrack",
    "benchmark",
];

/// Desktop utilities that both stores file as games, so neither manifest can tell them apart.
const STORE_UTILITY_NAMES: [&str; 4] = ["wallpaper engine", "crosshair x", "lossless scaling", "fpsmonitor"];

fn is_store_utility(name: &str) -> bool {
    let lower = name.to_lowercase();
    STORE_UTILITY_NAMES.iter().any(|u| lower.starts_with(u))
}

pub fn is_steam_tool(app_id: u32, name: &str) -> bool {
    let lower = format!(" {}", name.to_lowercase());
    STEAM_TOOL_IDS.contains(&app_id) || STEAM_TOOL_WORDS.iter().any(|w| lower.contains(w)) || is_store_utility(name)
}

/// `(app id, name, installdir)` from an `appmanifest_*.acf` of a fully installed game.
pub fn steam_manifest(text: &str) -> Option<(u32, String, String)> {
    let app_id: u32 = vdf_value(text, "appid")?.trim().parse().ok()?;
    let name = vdf_value(text, "name")?.trim().to_string();
    let dir = vdf_value(text, "installdir")?.trim().to_string();
    let flags: u32 = vdf_value(text, "StateFlags").and_then(|f| f.trim().parse().ok()).unwrap_or(0);
    if flags & STEAM_FULLY_INSTALLED == 0 || name.is_empty() || dir.is_empty() || is_steam_tool(app_id, &name) {
        return None;
    }
    Some((app_id, name, dir))
}

/// `(app name, display name, install folder, launch exe relative to it)` from an Epic `.item`
/// manifest. DLC carries its main game's name in `MainGameAppName` and is skipped, so are apps the
/// launcher files outside `games` (Unreal Engine, editors).
pub fn epic_manifest(json: &serde_json::Value) -> Option<(String, String, String, Option<String>)> {
    let s = |k: &str| json.get(k).and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
    let app = s("AppName");
    let name = s("DisplayName");
    let location = s("InstallLocation");
    if app.is_empty() || name.is_empty() || location.is_empty() || is_store_utility(&name) {
        return None;
    }
    let main = s("MainGameAppName");
    if !main.is_empty() && main != app {
        return None;
    }
    if json.get("bIsIncompleteInstall").and_then(|v| v.as_bool()) == Some(true) {
        return None;
    }
    if let Some(cats) = json.get("AppCategories").and_then(|v| v.as_array()) {
        if !cats.iter().any(|c| c.as_str() == Some("games")) {
            return None;
        }
    }
    let exe = s("LaunchExecutable");
    Some((app, name, location, (!exe.is_empty()).then_some(exe)))
}

fn squash(s: &str) -> String {
    s.chars().filter(|c| c.is_alphanumeric()).flat_map(char::to_lowercase).collect()
}

/// Steam's `installdir` is one folder name under `steamapps\common`. Anything else (an absolute
/// path, `..`, a separator) would let a tampered manifest point the scan anywhere.
pub fn plain_dir_name(name: &str) -> bool {
    let n = name.trim();
    !n.is_empty() && n != "." && n != ".." && !n.contains(['\\', '/', ':']) && !n.ends_with('.')
}

/// A store's install folder is only scanned when it is a real folder on a local drive that is not
/// shared by other programs: no network or device paths (touching one can send Windows credentials
/// to another machine), no drive roots, no Windows, profile, Program Files or temp folders.
pub fn install_dir_ok(path: &str) -> bool {
    #[cfg(all(target_os = "linux", not(test)))]
    return crate::games::game_linux_paths::install_dir_ok(path);
    #[cfg(not(all(target_os = "linux", not(test))))]
    install_dir_ok_windows(path)
}

#[cfg_attr(all(target_os = "linux", not(test)), allow(dead_code))]
fn install_dir_ok_windows(path: &str) -> bool {
    let p = path.trim().replace('/', "\\");
    let bytes = p.as_bytes();
    if bytes.len() < 3 || !bytes[0].is_ascii_alphabetic() || bytes[1] != b':' || bytes[2] != b'\\' {
        return false;
    }
    let comps: Vec<String> = p[3..].split('\\').filter(|c| !c.is_empty()).map(str::to_lowercase).collect();
    let Some(last) = comps.last() else {
        return false;
    };
    if comps.iter().any(|c| c == "." || c == "..") || comps[0] == "windows" {
        return false;
    }
    if UNSAFE_ROOT_NAMES.contains(&last.as_str()) {
        return false;
    }
    // C:\Users\<name> is the whole profile.
    !(comps[0] == "users" && comps.len() == 2)
}

/// Only plain relative steps, so `dir.join(rel)` cannot become an absolute or network path that
/// `canonicalize` would go and touch.
pub fn plain_relative(rel: &str) -> bool {
    let path = std::path::Path::new(rel);
    !rel.contains(':') && !rel.starts_with(['\\', '/']) && path.components().all(|c| matches!(c, std::path::Component::Normal(_)))
}

/// GOG stores the exe as a full path; the part under the install folder, compared without case
/// because the registry and the disk often disagree on it.
pub fn gog_relative_exe(dir: &str, exe: &str) -> Option<String> {
    let dir = dir.replace('/', "\\");
    let dir = dir.trim_end_matches('\\');
    let exe = exe.replace('/', "\\");
    let head = exe.get(..dir.len())?;
    let rest = exe.get(dir.len()..)?;
    (head.eq_ignore_ascii_case(dir) && rest.starts_with('\\')).then(|| rest.trim_start_matches('\\').to_string())
}

/// Files that ship next to a game but are never the game.
fn is_side_exe(name: &str) -> bool {
    let lower = name.to_lowercase();
    const WORDS: [&str; 10] = [
        "unins", "vc_redist", "vcredist", "dotnet", "directx", "uploader", "report", "helper", "editor", "server",
    ];
    is_helper_exe(&lower) || WORDS.iter().any(|w| lower.contains(w))
}

/// The game's main exe among `(relative path, size in bytes)` under its install folder. A name that
/// matches the game wins, then a shallower path, then the bigger file: engines put a small stub at
/// the top and the real binary deeper (`Game/Binaries/Win64/Game-Win64-Shipping.exe`), and that
/// stub is the one detection should key on, since folder rules cover the rest.
pub fn pick_main_exe(game_name: &str, candidates: &[(String, u64)]) -> Option<String> {
    let want = squash(game_name);
    let file = |p: &str| p.rsplit(['\\', '/']).next().unwrap_or(p).to_string();
    let stem_of = |name: &str| {
        let cut = name.len().checked_sub(4).filter(|&i| name.is_char_boundary(i))?;
        name[cut..].eq_ignore_ascii_case(".exe").then(|| name[..cut].to_string())
    };
    candidates
        .iter()
        .filter(|(p, _)| stem_of(&file(p)).is_some() && !is_side_exe(&file(p)))
        .max_by_key(|(p, size)| {
            let stem = squash(&stem_of(&file(p)).unwrap_or_default());
            let named = !want.is_empty() && !stem.is_empty() && (want.contains(&stem) || stem.contains(&want));
            let depth = p.matches(['\\', '/']).count();
            (named, std::cmp::Reverse(depth), *size)
        })
        .map(|(p, _)| p.clone())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn acf(id: u32, name: &str, flags: u32) -> String {
        format!(
            "\"AppState\"\n{{\n\t\"appid\"\t\t\"{id}\"\n\t\"name\"\t\t\"{name}\"\n\t\"StateFlags\"\t\t\"{flags}\"\n\t\"installdir\"\t\t\"{name}\"\n}}\n"
        )
    }

    #[test]
    fn steam_manifest_keeps_installed_games() {
        assert_eq!(steam_manifest(&acf(620, "Portal 2", 4)), Some((620, "Portal 2".into(), "Portal 2".into())));
    }

    #[test]
    fn steam_manifest_skips_partial_installs_and_tools() {
        assert_eq!(steam_manifest(&acf(620, "Portal 2", 1026)), None);
        assert_eq!(steam_manifest(&acf(228980, "Steamworks Common Redistributables", 4)), None);
        assert_eq!(steam_manifest(&acf(1493710, "Proton Experimental", 4)), None);
        assert_eq!(steam_manifest(&acf(9, "Valheim Dedicated Server", 4)), None);
    }

    #[test]
    fn epic_manifest_skips_dlc_and_non_games() {
        let game = serde_json::json!({"AppName": "Fortnite", "DisplayName": "Fortnite", "InstallLocation": "C:\\Games\\Fortnite", "LaunchExecutable": "FortniteGame/Binaries/Win64/FortniteLauncher.exe", "AppCategories": ["public", "games"]});
        assert!(epic_manifest(&game).is_some());
        let dlc = serde_json::json!({"AppName": "a1", "MainGameAppName": "Base", "DisplayName": "Pack", "InstallLocation": "C:\\X"});
        assert_eq!(epic_manifest(&dlc), None);
        let tool = serde_json::json!({"AppName": "UE_5.3", "DisplayName": "Unreal Engine", "InstallLocation": "C:\\UE", "AppCategories": ["engines"]});
        assert_eq!(epic_manifest(&tool), None);
        let utility = serde_json::json!({"AppName": "cx", "DisplayName": "Crosshair X", "InstallLocation": "C:\\CX", "AppCategories": ["games", "applications"]});
        assert_eq!(epic_manifest(&utility), None);
        assert!(is_steam_tool(431960, "Wallpaper Engine"));
    }

    #[test]
    fn pick_main_exe_prefers_named_then_shallow() {
        let files = vec![
            ("UnityCrashHandler64.exe".to_string(), 1_000_000),
            ("Hollow Knight.exe".to_string(), 600_000),
            ("tools\\big.exe".to_string(), 90_000_000),
        ];
        assert_eq!(pick_main_exe("Hollow Knight", &files).as_deref(), Some("Hollow Knight.exe"));
        let engine = vec![
            ("Stray.exe".to_string(), 300_000),
            ("Hk_project\\Binaries\\Win64\\Stray-Win64-Shipping.exe".to_string(), 80_000_000),
        ];
        assert_eq!(pick_main_exe("Stray", &engine).as_deref(), Some("Stray.exe"));
    }

    #[test]
    fn plain_dir_name_refuses_paths() {
        assert!(plain_dir_name("Portal 2"));
        for bad in ["", "..", ".", "..\\..\\Users", "C:\\Windows", "\\\\evil\\share", "a/b", "x:y", "trail."] {
            assert!(!plain_dir_name(bad), "{bad}");
        }
    }

    #[test]
    fn install_dir_ok_refuses_broad_and_network_folders() {
        for good in ["D:\\Hollow Knight", "C:\\Program Files\\Epic Games\\Fortnite", "C:\\Users\\a\\Games\\Celeste", "E:/GOG Games/Witcher 3"] {
            assert!(install_dir_ok(good), "{good}");
        }
        for bad in [
            "C:\\",
            "\\\\evil\\share\\game",
            "\\\\.\\pipe\\x",
            "\\\\?\\C:\\Game",
            "Game",
            "C:\\Windows\\System32\\x",
            "C:\\Program Files",
            "C:\\Users",
            "C:\\Users\\a",
            "C:\\Users\\a\\AppData",
            "C:\\Users\\a\\Downloads",
            "D:\\Games\\..\\..",
        ] {
            assert!(!install_dir_ok(bad), "{bad}");
        }
    }

    #[test]
    fn pick_main_exe_handles_odd_names() {
        let files = vec![("é.exe".to_string(), 1), ("ü".to_string(), 1), ("Game.EXE".to_string(), 2)];
        assert_eq!(pick_main_exe("Game", &files).as_deref(), Some("Game.EXE"));
    }

    #[test]
    fn plain_relative_refuses_escapes() {
        assert!(plain_relative("Bin\\Game.exe"));
        assert!(plain_relative("bin/game"));
        for bad in ["C:\\x.exe", "\\\\h\\s\\x.exe", "/x.exe", "/etc/passwd", "../x", "a/../../x", "./x", "/"] {
            assert!(!plain_relative(bad), "{bad}");
        }
        // A backslash is a separator only on Windows; elsewhere `..\x.exe` is one plain file name.
        #[cfg(windows)]
        for bad in ["..\\x.exe", "a\\..\\..\\x.exe"] {
            assert!(!plain_relative(bad), "{bad}");
        }
    }

    #[test]
    fn gog_relative_exe_ignores_case() {
        let dir = "C:\\GOG Games\\Witcher";
        assert_eq!(gog_relative_exe(dir, "c:\\gog games\\witcher\\bin\\w.exe").as_deref(), Some("bin\\w.exe"));
        assert_eq!(gog_relative_exe(dir, "C:\\GOG Games\\Witcher2\\w.exe"), None);
        assert_eq!(gog_relative_exe("C:\\GOG", "D:\\x.exe"), None);
    }

    #[test]
    fn pick_main_exe_skips_installers() {
        let files = vec![("unins000.exe".to_string(), 3_000_000), ("vc_redist.x64.exe".to_string(), 20_000_000)];
        assert_eq!(pick_main_exe("Game", &files), None);
    }
}
