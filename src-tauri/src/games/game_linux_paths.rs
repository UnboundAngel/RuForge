//! Linux counterparts of the Windows-path rules in `game_library.rs`, `game_folder.rs` and
//! `game_install.rs`: where Steam lives, which folders may be scanned, and which folder holds a
//! whole game. Native paths only; Wine's `Z:` paths are turned into these before they get here.

use std::path::PathBuf;

const SYSTEM_ROOTS: [&str; 14] = [
    "bin", "boot", "dev", "etc", "lib", "lib32", "lib64", "proc", "root", "sbin", "sys", "usr", "var", "tmp",
];

const SHARED_RUNTIME_PREFIXES: [&str; 7] = ["jdk", "jre", "java", "openjdk", "temurin", "python", "runtime"];

fn components(path: &str) -> Option<Vec<&str>> {
    let path = path.trim();
    if !path.starts_with('/') {
        return None;
    }
    Some(path.split('/').filter(|c| !c.is_empty()).collect())
}

/// Steam installs, native first then Flatpak and Snap, links resolved so `~/.steam/steam` and
/// `~/.local/share/Steam` count once.
pub fn steam_roots() -> Vec<PathBuf> {
    let Some(home) = std::env::var_os("HOME").map(PathBuf::from).filter(|h| h.is_absolute()) else {
        return Vec::new();
    };
    let flatpak = home.join(".var/app/com.valvesoftware.Steam");
    let candidates = [
        home.join(".local/share/Steam"),
        home.join(".steam/steam"),
        home.join(".steam/root"),
        flatpak.join(".local/share/Steam"),
        flatpak.join(".steam/steam"),
        home.join("snap/steam/common/.local/share/Steam"),
    ];
    let mut roots: Vec<PathBuf> = Vec::new();
    for dir in candidates {
        let Ok(real) = std::fs::canonicalize(&dir) else {
            continue;
        };
        if real.join("steamapps").is_dir() && !roots.contains(&real) {
            roots.push(real);
        }
    }
    roots
}

/// Linux `install_dir_ok`: an absolute path that is not a system folder, the home folder, or a
/// mount point (mounts hold other programs' files too).
pub fn install_dir_ok(path: &str) -> bool {
    let Some(comps) = components(path) else {
        return false;
    };
    let (Some(first), Some(last)) = (comps.first(), comps.last()) else {
        return false;
    };
    if comps.iter().any(|c| *c == "." || *c == "..") || SYSTEM_ROOTS.contains(first) {
        return false;
    }
    let lower = last.to_lowercase();
    if super::game_folder::UNSAFE_ROOT_NAMES.contains(&lower.as_str()) {
        return false;
    }
    match *first {
        "home" => comps.len() > 2,
        "mnt" | "media" => comps.len() > 2,
        "run" => comps.get(1) == Some(&"media") && comps.len() > 4,
        _ => true,
    }
}

/// Linux `game_root_for_exe`: the folder that holds a whole game, or None for an exe in a shared
/// place, so detection falls back to the exe name.
pub fn game_root_for_exe(exe_path: &str) -> Option<String> {
    let comps = components(exe_path)?;
    let (_, dirs) = comps.split_last()?;
    let lower: Vec<String> = dirs.iter().map(|c| c.to_lowercase()).collect();
    let keep = if let Some(i) = lower.windows(2).position(|w| w[0] == "steamapps" && w[1] == "common") {
        (i + 3 <= dirs.len()).then_some(i + 3)
    } else if let Some(i) = lower.iter().position(|c| c == "binaries").filter(|&i| i >= 2) {
        Some(i - 1)
    } else {
        Some(dirs.len())
    }?;
    let kept = &dirs[..keep.min(dirs.len())];
    if kept.is_empty() || kept.iter().any(|c| SHARED_RUNTIME_PREFIXES.iter().any(|p| c.to_lowercase().starts_with(p))) {
        return None;
    }
    let root = format!("/{}", kept.join("/"));
    install_dir_ok(&root).then_some(root)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn install_dirs() {
        assert!(install_dir_ok("/home/u/.local/share/Steam"));
        assert!(install_dir_ok("/mnt/data/SteamLibrary"));
        assert!(!install_dir_ok("/home/u"));
        assert!(!install_dir_ok("/mnt/data"));
        assert!(!install_dir_ok("/usr/share/games"));
        assert!(!install_dir_ok("/home/u/x/../y"));
        assert!(!install_dir_ok("relative/dir"));
    }

    #[test]
    fn game_roots() {
        assert_eq!(
            game_root_for_exe("/home/u/.local/share/Steam/steamapps/common/Celeste/Celeste.exe").as_deref(),
            Some("/home/u/.local/share/Steam/steamapps/common/Celeste")
        );
        assert_eq!(
            game_root_for_exe("/home/u/.steam/steamapps/common/Pal/Pal/Binaries/Win64/x.exe").as_deref(),
            Some("/home/u/.steam/steamapps/common/Pal")
        );
        assert_eq!(game_root_for_exe("/usr/bin/foo"), None);
    }
}
