//! Pure game matching for `game_detect.rs`. No Win32 or Tauri here so the test harness can compile it.

use serde::Deserialize;

#[derive(Debug, Clone, Default, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct GameRule {
    pub id: String,
    pub exe: String,
    #[serde(default)]
    pub title_pattern: Option<String>,
    /// Install folders. Any process whose image path sits under one counts as the game.
    #[serde(default)]
    pub folders: Vec<String>,
    /// Package family name of an Xbox app or Store install.
    #[serde(default)]
    pub package_family: Option<String>,
    /// `folders` run through `normalize_folder` once by `prepare`, so a tick does no string work on them.
    #[serde(skip)]
    pub norm_folders: Vec<String>,
}

impl GameRule {
    pub fn prepare(&mut self) {
        self.norm_folders = self
            .folders
            .iter()
            .map(|f| normalize_folder(f))
            .filter(|f| !f.is_empty())
            .collect();
    }
}

/// What the poller knows about the foreground process.
#[derive(Debug, Clone, Copy)]
pub struct Candidate<'a> {
    /// Full image path, or just the exe name when Windows would not give the path.
    pub path: &'a str,
    pub title: &'a str,
    pub package_family: Option<&'a str>,
}

/// File name of a full image path, either separator.
pub fn exe_file_name(path: &str) -> &str {
    path.rsplit(['\\', '/']).next().unwrap_or(path)
}

/// Lowercase, backslashes, and the `\\?\` and `\\?\UNC\` verbatim prefixes folded into the plain
/// `D:\` and `\\server\share` forms.
fn normalize_path(path: &str) -> String {
    let s = path.trim().replace('/', "\\").to_lowercase();
    if let Some(rest) = s.strip_prefix("\\\\?\\unc\\") {
        return format!("\\\\{rest}");
    }
    match s.strip_prefix("\\\\?\\") {
        Some(rest) => rest.to_string(),
        None => s,
    }
}

/// `normalize_path` plus one trailing backslash. The trailing slash stops `D:\Games\Foo` from also
/// matching `D:\Games\Foobar`. Empty input stays empty.
pub fn normalize_folder(path: &str) -> String {
    let s = normalize_path(path);
    let s = s.trim_end_matches('\\');
    if s.is_empty() {
        return String::new();
    }
    format!("{s}\\")
}

#[cfg(test)]
pub fn path_in_folder(path: &str, folder: &str) -> bool {
    let folder = normalize_folder(folder);
    !folder.is_empty() && normalize_path(path).starts_with(&folder)
}

/// Helpers that ship inside game folders but are not the game: crash reporters, anti-cheat
/// bootstrappers, installers. A folder match skips them; an exe the user picked by hand still matches.
pub fn is_helper_exe(exe: &str) -> bool {
    let name = exe.to_lowercase();
    const CONTAINS: [&str; 7] = [
        "crashreport",
        "crashhandler",
        "easyanticheat",
        "beservice",
        "setup",
        "redist",
        "launcher",
    ];
    CONTAINS.iter().any(|p| name.contains(p))
        || name == "start_protected_game.exe"
        || name.ends_with("_be.exe")
        || name == "dxsetup.exe"
}

/// Overlays that take focus from the game without being a different program: keep the last state.
pub fn is_passthrough_exe(exe: &str) -> bool {
    const LIST: [&str; 6] = [
        "gamebar.exe",
        "gamebarpresencewriter.exe",
        "gameoverlayui.exe",
        "nvidia overlay.exe",
        "nvidia share.exe",
        "amdrsserv.exe",
    ];
    LIST.iter().any(|p| exe.eq_ignore_ascii_case(p))
}

/// Case-insensitive. `^` anchors the start, `$` the end; without either the pattern is a substring.
pub fn title_matches(pattern: &str, title: &str) -> bool {
    let pattern = pattern.trim();
    if pattern.is_empty() {
        return true;
    }
    let (start, rest) = match pattern.strip_prefix('^') {
        Some(r) => (true, r),
        None => (false, pattern),
    };
    let (end, needle) = match rest.strip_suffix('$') {
        Some(r) => (true, r),
        None => (false, rest),
    };
    let needle = needle.to_lowercase();
    let title = title.to_lowercase();
    match (start, end) {
        (true, true) => title == needle,
        (true, false) => title.starts_with(&needle),
        (false, true) => title.ends_with(&needle),
        (false, false) => title.contains(&needle),
    }
}

fn has_title_pattern(rule: &GameRule) -> bool {
    rule.title_pattern.as_deref().is_some_and(|p| !p.trim().is_empty())
}

/// Higher is more specific: package, then the deepest install folder, then exe plus title, then a bare exe.
fn score(rule: &GameRule, c: &Candidate, path: &str, helper: bool) -> Option<usize> {
    let exe = exe_file_name(c.path);
    if let (Some(want), Some(have)) = (rule.package_family.as_deref(), c.package_family) {
        if want.eq_ignore_ascii_case(have) {
            return Some(4_000_000);
        }
    }
    if !helper {
        let deepest = rule
            .norm_folders
            .iter()
            .filter(|f| path.starts_with(f.as_str()))
            .map(|f| f.len())
            .max();
        if let Some(len) = deepest {
            return Some(3_000_000 + len);
        }
    }
    if !rule.exe.is_empty() && exe_file_name(&rule.exe).eq_ignore_ascii_case(exe) {
        let title_ok = rule
            .title_pattern
            .as_deref()
            .map_or(true, |p| title_matches(p, c.title));
        if title_ok {
            return Some(if has_title_pattern(rule) { 2_000_000 } else { 1_000_000 });
        }
    }
    None
}

/// Rules must have been through `GameRule::prepare` for their folders to count.
pub fn match_game<'a>(rules: &'a [GameRule], c: &Candidate) -> Option<&'a GameRule> {
    let path = normalize_path(c.path);
    let helper = is_helper_exe(exe_file_name(c.path));
    let mut best: Option<(usize, &GameRule)> = None;
    for rule in rules {
        if let Some(s) = score(rule, c, &path, helper) {
            if best.map_or(true, |(b, _)| s > b) {
                best = Some((s, rule));
            }
        }
    }
    best.map(|(_, r)| r)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rule(id: &str, exe: &str, title: Option<&str>) -> GameRule {
        GameRule {
            id: id.into(),
            exe: exe.into(),
            title_pattern: title.map(Into::into),
            ..Default::default()
        }
    }

    fn with_folder(mut r: GameRule, folder: &str) -> GameRule {
        r.folders.push(folder.into());
        r.prepare();
        r
    }

    fn cand<'a>(path: &'a str, title: &'a str) -> Candidate<'a> {
        Candidate {
            path,
            title,
            package_family: None,
        }
    }

    fn builtins() -> Vec<GameRule> {
        vec![
            rule("minecraft-bedrock", "Minecraft.Windows.exe", None),
            rule("minecraft-java", "javaw.exe", Some("^Minecraft")),
        ]
    }

    fn id<'a>(hit: Option<&'a GameRule>) -> Option<&'a str> {
        hit.map(|r| r.id.as_str())
    }

    #[test]
    fn exe_matches_case_insensitive_from_full_path() {
        let rules = builtins();
        let hit = match_game(
            &rules,
            &cand(r"C:\XboxGames\Minecraft\Content\minecraft.windows.EXE", "Minecraft"),
        );
        assert_eq!(id(hit), Some("minecraft-bedrock"));
    }

    #[test]
    fn title_pattern_gates_shared_exe() {
        let rules = builtins();
        assert_eq!(
            id(match_game(&rules, &cand(r"C:\jdk\bin\javaw.exe", "Minecraft 1.21.4"))),
            Some("minecraft-java")
        );
        assert!(match_game(&rules, &cand(r"C:\jdk\bin\javaw.exe", "IntelliJ IDEA")).is_none());
        assert!(match_game(&rules, &cand(r"C:\jdk\bin\javaw.exe", "Not Minecraft")).is_none());
    }

    #[test]
    fn title_pattern_anchors() {
        assert!(title_matches("^mine", "Minecraft"));
        assert!(!title_matches("^craft", "Minecraft"));
        assert!(title_matches("craft$", "Minecraft"));
        assert!(title_matches("^minecraft$", "MINECRAFT"));
        assert!(!title_matches("^minecraft$", "Minecraft 1.21"));
        assert!(title_matches("necr", "Minecraft"));
        assert!(title_matches("", "anything"));
    }

    #[test]
    fn specific_rule_beats_bare_exe_rule() {
        let rules = vec![
            rule("any-java", "javaw.exe", None),
            rule("minecraft-java", "javaw.exe", Some("^Minecraft")),
        ];
        assert_eq!(id(match_game(&rules, &cand("javaw.exe", "Minecraft"))), Some("minecraft-java"));
        assert_eq!(id(match_game(&rules, &cand("javaw.exe", "Other"))), Some("any-java"));
    }

    #[test]
    fn unknown_exe_is_none() {
        assert!(match_game(&builtins(), &cand("notepad.exe", "Minecraft")).is_none());
    }

    #[test]
    fn normalize_folder_is_comparable() {
        assert_eq!(normalize_folder(r"D:/Games\Foo"), r"d:\games\foo\");
        assert_eq!(normalize_folder(r"\\?\D:\Games\Foo\"), r"d:\games\foo\");
        assert_eq!(normalize_folder("  "), "");
    }

    #[test]
    fn unc_paths_normalize_and_match() {
        assert_eq!(normalize_folder(r"\\?\UNC\Server\Share\Games\Foo"), r"\\server\share\games\foo\");
        assert_eq!(normalize_folder(r"\\Server\Share\Games\Foo\"), r"\\server\share\games\foo\");
        let rules = vec![with_folder(rule("g", "g.exe", None), r"\\?\UNC\nas\games\Foo")];
        assert!(match_game(&rules, &cand(r"\\NAS\Games\Foo\Bin\x.exe", "x")).is_some());
        assert!(match_game(&rules, &cand(r"\\NAS\Games\Foobar\x.exe", "x")).is_none());
    }

    #[test]
    fn folder_does_not_match_sibling_with_same_prefix() {
        assert!(path_in_folder(r"D:\Games\Foo\a.exe", r"d:\games\foo"));
        assert!(!path_in_folder(r"D:\Games\Foobar\a.exe", r"d:\games\foo"));
    }

    #[test]
    fn folder_catches_launcher_stub_swap() {
        let palworld = with_folder(rule("palworld", "Palworld.exe", None), r"D:\Steam\steamapps\common\Palworld");
        let rules = vec![palworld];
        let shipping = r"D:\Steam\steamapps\common\Palworld\Pal\Binaries\Win64\Palworld-Win64-Shipping.exe";
        assert_eq!(id(match_game(&rules, &cand(shipping, "Pal"))), Some("palworld"));
    }

    #[test]
    fn folder_skips_crash_reporters_and_anti_cheat() {
        let rules = vec![with_folder(rule("g", "g.exe", None), r"D:\Games\G")];
        for helper in [
            r"D:\Games\G\CrashReportClient.exe",
            r"D:\Games\G\UnityCrashHandler64.exe",
            r"D:\Games\G\start_protected_game.exe",
            r"D:\Games\G\EasyAntiCheat\EasyAntiCheat_EOS_Setup.exe",
            r"D:\Games\G\GameName_BE.exe",
            r"D:\Games\G\Launcher.exe",
        ] {
            assert!(match_game(&rules, &cand(helper, "x")).is_none(), "{helper}");
        }
        assert!(match_game(&rules, &cand(r"D:\Games\G\g.exe", "x")).is_some());
    }

    #[test]
    fn exe_the_user_picked_matches_even_if_it_looks_like_a_helper() {
        let rules = vec![with_folder(rule("g", "GameLauncher.exe", None), r"D:\Games\G")];
        assert!(match_game(&rules, &cand(r"D:\Games\G\GameLauncher.exe", "x")).is_some());
    }

    #[test]
    fn deepest_folder_wins() {
        let rules = vec![
            with_folder(rule("outer", "a.exe", None), r"D:\Games"),
            with_folder(rule("inner", "b.exe", None), r"D:\Games\Inner"),
        ];
        assert_eq!(id(match_game(&rules, &cand(r"D:\Games\Inner\x.exe", "x"))), Some("inner"));
    }

    #[test]
    fn package_family_wins_over_everything() {
        let mut bedrock = rule("bedrock", "Minecraft.Windows.exe", None);
        bedrock.package_family = Some("Microsoft.MinecraftUWP_8wekyb3d8bbwe".into());
        let other = with_folder(rule("other", "x.exe", None), r"C:\XboxGames");
        let rules = vec![other, bedrock];
        let c = Candidate {
            path: r"C:\XboxGames\Minecraft\Content\Minecraft.Windows.exe",
            title: "Minecraft",
            package_family: Some("microsoft.minecraftuwp_8wekyb3d8bbwe"),
        };
        assert_eq!(id(match_game(&rules, &c)), Some("bedrock"));
    }

    #[test]
    fn passthrough_overlays() {
        assert!(is_passthrough_exe("GameBar.exe"));
        assert!(is_passthrough_exe("NVIDIA Overlay.exe"));
        assert!(!is_passthrough_exe("Palworld.exe"));
    }
}
