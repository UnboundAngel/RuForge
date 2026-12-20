//! Pure install-folder logic for `game_install.rs`: Steam VDF reading and picking a safe folder
//! root from an exe path. No Win32, Tauri or disk access so the test harness can compile it.

/// Quoted strings on one VDF line, e.g. `"path"		"D:\\Steam"` gives `["path", "D:\Steam"]`.
fn quoted(line: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut cur = String::new();
    let mut inside = false;
    let mut chars = line.chars();
    while let Some(c) = chars.next() {
        match (inside, c) {
            (false, '"') => inside = true,
            (true, '"') => {
                out.push(std::mem::take(&mut cur));
                inside = false;
            }
            (true, '\\') => match chars.next() {
                Some('\\') => cur.push('\\'),
                Some('"') => cur.push('"'),
                Some(o) => {
                    cur.push('\\');
                    cur.push(o);
                }
                None => {}
            },
            (true, c) => cur.push(c),
            _ => {}
        }
    }
    out
}

/// Value of the first `"key"  "value"` line.
pub fn vdf_value(text: &str, key: &str) -> Option<String> {
    text.lines().find_map(|line| {
        let q = quoted(line);
        (q.len() == 2 && q[0].eq_ignore_ascii_case(key)).then(|| q[1].clone())
    })
}

/// Every library root in `libraryfolders.vdf`.
pub fn vdf_library_paths(text: &str) -> Vec<String> {
    text.lines()
        .filter_map(|line| {
            let q = quoted(line);
            (q.len() == 2 && q[0].eq_ignore_ascii_case("path")).then(|| q[1].clone())
        })
        .collect()
}

pub(crate) const UNSAFE_ROOT_NAMES: [&str; 18] = [
    "program files",
    "program files (x86)",
    "windows",
    "system32",
    "desktop",
    "downloads",
    "documents",
    "users",
    "programdata",
    "games",
    "game",
    "apps",
    "steamapps",
    "common",
    "xboxgames",
    "windowsapps",
    "appdata",
    "temp",
];

const SHARED_RUNTIME_PREFIXES: [&str; 7] = ["jdk", "jre", "java", "openjdk", "temurin", "python", "runtime"];

/// The folder that holds a whole game, or None when the exe sits somewhere shared (a drive root,
/// Program Files, a Java or Python install). None means "match this game by exe name instead".
pub fn game_root_for_exe(exe_path: &str) -> Option<String> {
    #[cfg(all(target_os = "linux", not(test)))]
    return crate::games::game_linux_paths::game_root_for_exe(exe_path);
    #[cfg(not(all(target_os = "linux", not(test))))]
    game_root_for_exe_windows(exe_path)
}

#[cfg_attr(all(target_os = "linux", not(test)), allow(dead_code))]
fn game_root_for_exe_windows(exe_path: &str) -> Option<String> {
    let raw = exe_path.trim().replace('/', "\\");
    let lowered = raw.to_lowercase();
    let path = if lowered.starts_with("\\\\?\\unc\\") {
        format!("\\\\{}", &raw[8..])
    } else if lowered.starts_with("\\\\?\\") {
        raw[4..].to_string()
    } else {
        raw
    };
    // `\\server\share\...`: the server and share count as the "drive", so a share root is refused.
    let unc = path.starts_with("\\\\");
    let drive_parts = if unc { 2 } else { 1 };
    let comps: Vec<&str> = path.split('\\').filter(|c| !c.is_empty()).collect();
    if comps.len() < 2 + drive_parts {
        return None;
    }
    let lower: Vec<String> = comps.iter().map(|c| c.to_lowercase()).collect();
    let exe = lower.last()?.as_str();
    if ["java.exe", "javaw.exe", "python.exe", "pythonw.exe"].contains(&exe) {
        return None;
    }
    let dirs = &lower[..lower.len() - 1];

    let keep = if let Some(i) = dirs.windows(2).position(|w| w[0] == "steamapps" && w[1] == "common") {
        (i + 3 <= dirs.len()).then_some(i + 3)
    } else if let Some(i) = dirs.iter().position(|c| c == "xboxgames") {
        // XboxGames\<Game>\Content holds the exes; keep Content so a sibling Config folder stays out.
        if dirs.get(i + 2).is_some_and(|c| c == "content") {
            Some(i + 3)
        } else {
            (i + 2 <= dirs.len()).then_some(i + 2)
        }
    } else if let Some(i) = dirs
        .iter()
        .position(|c| c == "binaries")
        .filter(|&i| i >= 2)
    {
        // Unreal: <Game>\<Project>\Binaries\Win64\x.exe, and the launcher stub lives in <Game>.
        Some(i - 1)
    } else {
        Some(dirs.len())
    }?;

    let kept = &lower[..keep.min(dirs.len())];
    if kept.len() < 1 + drive_parts {
        return None;
    }
    let last = kept.last()?.as_str();
    if UNSAFE_ROOT_NAMES.contains(&last) {
        return None;
    }
    if kept
        .iter()
        .skip(drive_parts)
        .any(|c| SHARED_RUNTIME_PREFIXES.iter().any(|p| c.starts_with(p)))
    {
        return None;
    }
    let root = comps[..keep.min(dirs.len())].join("\\");
    Some(if unc { format!("\\\\{root}") } else { root })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_vdf_values_and_escaped_paths() {
        let vdf = "\"libraryfolders\"\n{\n\t\"0\"\n\t{\n\t\t\"path\"\t\t\"C:\\\\Program Files (x86)\\\\Steam\"\n\t}\n\t\"1\"\n\t{\n\t\t\"path\"\t\t\"D:\\\\SteamLibrary\"\n\t}\n}";
        assert_eq!(
            vdf_library_paths(vdf),
            vec![r"C:\Program Files (x86)\Steam".to_string(), r"D:\SteamLibrary".to_string()]
        );
        let acf = "\"AppState\"\n{\n\t\"appid\"\t\t\"1623730\"\n\t\"installdir\"\t\t\"Palworld\"\n}";
        assert_eq!(vdf_value(acf, "installdir").as_deref(), Some("Palworld"));
        assert_eq!(vdf_value(acf, "missing"), None);
    }

    #[test]
    fn steam_exe_walks_up_to_the_game_folder() {
        assert_eq!(
            game_root_for_exe(r"D:\Steam\steamapps\common\Palworld\Pal\Binaries\Win64\Palworld-Win64-Shipping.exe")
                .as_deref(),
            Some(r"D:\Steam\steamapps\common\Palworld")
        );
        assert_eq!(
            game_root_for_exe(r"D:\Steam\steamapps\common\Celeste\Celeste.exe").as_deref(),
            Some(r"D:\Steam\steamapps\common\Celeste")
        );
    }

    #[test]
    fn xbox_exe_keeps_the_content_folder() {
        assert_eq!(
            game_root_for_exe(r"C:\XboxGames\Minecraft Launcher\Content\Minecraft.exe").as_deref(),
            Some(r"C:\XboxGames\Minecraft Launcher\Content")
        );
    }

    #[test]
    fn unreal_layout_outside_a_library_goes_up_above_the_project() {
        assert_eq!(
            game_root_for_exe(r"E:\Epic\Fortnite\FortniteGame\Binaries\Win64\FortniteClient-Win64-Shipping.exe")
                .as_deref(),
            Some(r"E:\Epic\Fortnite")
        );
    }

    #[test]
    fn plain_game_folder_is_its_own_root() {
        assert_eq!(game_root_for_exe(r"D:\Games\Hades\Hades.exe").as_deref(), Some(r"D:\Games\Hades"));
    }

    #[test]
    fn network_share_games_keep_their_unc_root() {
        assert_eq!(
            game_root_for_exe(r"\\nas\games\Hades\Hades.exe").as_deref(),
            Some(r"\\nas\games\Hades")
        );
        assert_eq!(
            game_root_for_exe(r"\\?\UNC\nas\games\Hades\bin\Hades.exe").as_deref(),
            Some(r"\\nas\games\Hades\bin")
        );
        assert_eq!(game_root_for_exe(r"\\nas\games\Hades.exe"), None);
        assert_eq!(game_root_for_exe(r"\\nas\games\game.exe"), None);
    }

    #[test]
    fn shared_places_are_refused() {
        for p in [
            r"D:\game.exe",
            r"D:\Games\game.exe",
            r"C:\Program Files\game.exe",
            r"C:\Windows\System32\notepad.exe",
            r"C:\Users\me\Downloads\game.exe",
            r"C:\Program Files\Java\jdk-21\bin\javaw.exe",
            r"C:\Users\me\AppData\Local\Programs\Python\Python312\python.exe",
        ] {
            assert_eq!(game_root_for_exe(p), None, "{p}");
        }
    }
}
