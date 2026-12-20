//! Games the stores say are installed (Steam, Epic, GOG), so a game can be added before it ever
//! runs and the games list can fill itself in. Parsing lives in `game_library.rs`. Nothing found
//! here is ever run or opened; the exe is only read for its icon.

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use crate::games::game_install::{read_capped, safe_install_dir, steam_libraries};
use crate::games::game_library::{
    epic_manifest, gog_relative_exe, pick_main_exe, plain_dir_name, plain_relative, steam_manifest, InstalledGame,
};

const MAX_DEPTH: u8 = 4;
/// Per game. A big install has tens of thousands of files; the main exe sits near the top.
const MAX_VISITED: usize = 4000;
/// Whole scan, so a library of hundreds of games on a slow drive still ends.
const MAX_VISITED_TOTAL: usize = 250_000;
const MAX_GAMES: usize = 400;
/// Manifest folder entries looked at per store folder; real ones hold a few hundred at most.
const MAX_MANIFESTS: usize = 3000;
/// Under the page's own 30 s timeout, so a slow or sleeping drive gives a partial list, not none.
const SCAN_BUDGET: Duration = Duration::from_secs(20);
/// Add game and the launch auto-add both ask; one scan serves both.
const SCAN_REUSE: Duration = Duration::from_secs(30);

#[cfg(windows)]
fn hidden_or_system(meta: &std::fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    meta.file_attributes() & (0x2 | 0x4) != 0
}

#[cfg(not(windows))]
fn hidden_or_system(_: &std::fs::Metadata) -> bool {
    false
}

struct Scan {
    out: Vec<InstalledGame>,
    keys: HashSet<String>,
    visited: usize,
    deadline: Instant,
}

impl Scan {
    fn done(&self) -> bool {
        self.out.len() >= MAX_GAMES || self.visited >= MAX_VISITED_TOTAL || Instant::now() >= self.deadline
    }

    fn add(&mut self, key: String, name: String, steam_app_id: Option<u32>, dir: &Path, exe_path: String) {
        if self.keys.insert(key.clone()) {
            let install_dir = dir.to_string_lossy().into_owned();
            self.out.push(InstalledGame { key, name, steam_app_id, install_dir, exe_path });
        }
    }

    fn main_exe(&mut self, name: &str, dir: &Path) -> Option<String> {
        let budget = MAX_VISITED.min(MAX_VISITED_TOTAL.saturating_sub(self.visited));
        let mut walk = ExeWalk { root: dir, found: Vec::new(), visited: 0, budget, deadline: self.deadline };
        walk.dir(dir, 0);
        self.visited += walk.visited;
        pick_main_exe(name, &walk.found).map(|rel| dir.join(rel).to_string_lossy().into_owned())
    }

    /// A store-named exe, kept when it is an `.exe` file inside the install folder, else the walk's pick.
    fn named_or_main_exe(&mut self, name: &str, dir: &Path, named: Option<&str>) -> Option<String> {
        named.and_then(|rel| exe_inside(dir, rel)).or_else(|| self.main_exe(name, dir))
    }
}

struct ExeWalk<'a> {
    root: &'a Path,
    found: Vec<(String, u64)>,
    visited: usize,
    budget: usize,
    deadline: Instant,
}

impl ExeWalk<'_> {
    fn dir(&mut self, dir: &Path, depth: u8) {
        if depth > MAX_DEPTH || self.visited >= self.budget || Instant::now() >= self.deadline {
            return;
        }
        let Ok(rd) = std::fs::read_dir(dir) else {
            return;
        };
        let entries: Vec<_> = rd.flatten().take(self.budget - self.visited).collect();
        self.visited += entries.len();
        for entry in entries {
            if entry.file_name().to_string_lossy().starts_with('.') {
                continue;
            }
            // DirEntry metadata does not follow links, so junctions and symlinks are never walked.
            let Ok(meta) = entry.metadata() else {
                continue;
            };
            if meta.file_type().is_symlink() || hidden_or_system(&meta) {
                continue;
            }
            let path = entry.path();
            if meta.is_dir() {
                self.dir(&path, depth + 1);
            } else if is_exe(&path) {
                if let Ok(rel) = path.strip_prefix(self.root) {
                    self.found.push((rel.to_string_lossy().into_owned(), meta.len()));
                }
            }
        }
    }
}

fn is_exe(path: &Path) -> bool {
    path.extension().is_some_and(|e| e.eq_ignore_ascii_case("exe"))
}

fn exe_inside(dir: &Path, rel: &str) -> Option<String> {
    let rel = rel.trim();
    if !plain_relative(rel) || !is_exe(Path::new(rel)) {
        return None;
    }
    let path = dir.join(rel);
    let real = std::fs::canonicalize(&path).ok()?;
    let root = std::fs::canonicalize(dir).ok()?;
    (real.starts_with(&root) && real.is_file()).then(|| path.to_string_lossy().into_owned())
}

/// Store files in `dir` whose lowercased name passes `want`, capped so a junk-filled folder ends.
fn manifest_files(dir: &Path, want: impl Fn(&str) -> bool) -> Vec<PathBuf> {
    let Ok(rd) = std::fs::read_dir(dir) else {
        return Vec::new();
    };
    rd.flatten()
        .take(MAX_MANIFESTS)
        .filter(|e| want(&e.file_name().to_string_lossy().to_lowercase()))
        .map(|e| e.path())
        .collect()
}

fn steam_games(scan: &mut Scan) {
    for lib in steam_libraries() {
        let apps = lib.join("steamapps");
        let files = manifest_files(&apps, |f| f.starts_with("appmanifest_") && f.ends_with(".acf"));
        for file in files {
            if scan.done() {
                return;
            }
            let Some((id, name, dir)) = read_capped(&file).as_deref().and_then(steam_manifest) else {
                continue;
            };
            let key = format!("steam:{id}");
            if scan.keys.contains(&key) || !plain_dir_name(&dir) {
                continue;
            }
            let Some(path) = safe_install_dir(&apps.join("common").join(&dir)) else {
                continue;
            };
            if let Some(exe_path) = scan.main_exe(&name, &path) {
                scan.add(key, name, Some(id), &path, exe_path);
            }
        }
    }
}

fn epic_games(scan: &mut Scan) {
    let Some(base) = std::env::var_os("ProgramData") else {
        return;
    };
    let files = manifest_files(&Path::new(&base).join("Epic\\EpicGamesLauncher\\Data\\Manifests"), |f| f.ends_with(".item"));
    for file in files {
        if scan.done() {
            return;
        }
        let Some(json) = read_capped(&file).and_then(|t| serde_json::from_str(&t).ok()) else {
            continue;
        };
        let Some((app, name, location, exe)) = epic_manifest(&json) else {
            continue;
        };
        let key = format!("epic:{app}");
        if scan.keys.contains(&key) {
            continue;
        }
        let Some(dir) = safe_install_dir(Path::new(&location)) else {
            continue;
        };
        if let Some(exe_path) = scan.named_or_main_exe(&name, &dir, exe.as_deref()) {
            scan.add(key, name, None, &dir, exe_path);
        }
    }
}

#[cfg(windows)]
mod gog {
    use windows::core::{HSTRING, PCWSTR, PWSTR};
    use windows::Win32::Foundation::{ERROR_MORE_DATA, ERROR_SUCCESS};
    use windows::Win32::System::Registry::{
        RegCloseKey, RegEnumKeyExW, RegGetValueW, RegOpenKeyExW, HKEY, HKEY_LOCAL_MACHINE, KEY_READ, RRF_RT_REG_SZ,
    };

    const ROOT: &str = "SOFTWARE\\WOW6432Node\\GOG.com\\Games";
    /// Subkeys looked at; GOG ids are short numbers, so this only bounds a damaged hive.
    const MAX_KEYS: u32 = 2000;

    fn value(key: HKEY, sub: &str, name: &str) -> Option<String> {
        let mut buf = [0u16; 1024];
        let mut size = (buf.len() * 2) as u32;
        let status = unsafe {
            RegGetValueW(
                key,
                &HSTRING::from(sub),
                &HSTRING::from(name),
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
        let text = String::from_utf16_lossy(&buf[..len]);
        let text = text.trim_end_matches('\0').trim().to_string();
        (!text.is_empty() && !text.contains('\0')).then_some(text)
    }

    /// `(game id, name, install folder, exe)` per installed GOG game. DLC names its base game in
    /// `dependsOn` and is skipped.
    pub fn entries() -> Vec<(String, String, String, Option<String>)> {
        let mut key = HKEY::default();
        let root = HSTRING::from(ROOT);
        if unsafe { RegOpenKeyExW(HKEY_LOCAL_MACHINE, PCWSTR(root.as_ptr()), None, KEY_READ, &mut key) } != ERROR_SUCCESS {
            return Vec::new();
        }
        let mut out = Vec::new();
        for index in 0..MAX_KEYS {
            if out.len() >= super::MAX_GAMES {
                break;
            }
            let mut name = [0u16; 256];
            let mut len = name.len() as u32;
            let status = unsafe {
                RegEnumKeyExW(key, index, Some(PWSTR(name.as_mut_ptr())), &mut len, None, None, None, None)
            };
            // A name too long for the buffer is not a GOG id; skip it instead of ending the list.
            if status == ERROR_MORE_DATA {
                continue;
            }
            if status != ERROR_SUCCESS {
                break;
            }
            let id = String::from_utf16_lossy(&name[..len as usize]);
            if value(key, &id, "dependsOn").is_some() {
                continue;
            }
            let (Some(title), Some(path)) = (value(key, &id, "gameName"), value(key, &id, "path")) else {
                continue;
            };
            out.push((id.clone(), title, path, value(key, &id, "exe")));
        }
        unsafe {
            let _ = RegCloseKey(key);
        }
        out
    }
}

#[cfg(windows)]
fn gog_games(scan: &mut Scan) {
    for (id, name, location, exe) in gog::entries() {
        if scan.done() {
            return;
        }
        let key = format!("gog:{id}");
        if scan.keys.contains(&key) {
            continue;
        }
        let Some(dir) = safe_install_dir(Path::new(&location)) else {
            continue;
        };
        let named = exe.as_deref().and_then(|e| gog_relative_exe(&location, e));
        if let Some(exe_path) = scan.named_or_main_exe(&name, &dir, named.as_deref()) {
            scan.add(key, name, None, &dir, exe_path);
        }
    }
}

#[cfg(not(windows))]
fn gog_games(_: &mut Scan) {}

fn scan_now() -> Vec<InstalledGame> {
    let mut scan = Scan { out: Vec::new(), keys: HashSet::new(), visited: 0, deadline: Instant::now() + SCAN_BUDGET };
    steam_games(&mut scan);
    epic_games(&mut scan);
    gog_games(&mut scan);
    let mut out = scan.out;
    out.truncate(MAX_GAMES);
    // Steam's registry root and Epic manifests use forward slashes; the shell icon API refuses them.
    #[cfg(not(target_os = "linux"))]
    for g in &mut out {
        g.exe_path = g.exe_path.replace('/', "\\");
        g.install_dir = g.install_dir.replace('/', "\\");
    }
    out
}

/// The last scan and when it finished. Paths stay here; the page refers to entries by key.
static LAST_SCAN: Mutex<Option<(Instant, Vec<InstalledGame>)>> = Mutex::new(None);
/// Held for a whole scan, so a second caller waits for the running one and reuses its result
/// instead of walking every drive again in parallel.
static SCAN_LOCK: Mutex<()> = Mutex::new(());

fn scan_shared() -> Vec<InstalledGame> {
    let _running = SCAN_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    if let Some((at, games)) = LAST_SCAN.lock().ok().and_then(|l| l.clone()) {
        if at.elapsed() < SCAN_REUSE {
            return games;
        }
    }
    let games = scan_now();
    if let Ok(mut last) = LAST_SCAN.lock() {
        *last = Some((Instant::now(), games.clone()));
    }
    games
}

/// Every installed game RuForge can find a main exe for.
#[tauri::command]
pub async fn game_installed_list() -> Result<Vec<InstalledGame>, String> {
    tauri::async_runtime::spawn_blocking(scan_shared).await.map_err(|e| e.to_string())
}

pub(crate) fn scanned(key: &str) -> Option<InstalledGame> {
    LAST_SCAN.lock().ok()?.as_ref()?.1.iter().find(|g| g.key == key).cloned()
}

/// Adds one entry of the last scan to the library by key: caches its icon under `id` and returns
/// its install folders. The page never hands a path back, so it cannot steer what gets read.
#[tauri::command]
pub async fn game_installed_adopt(app: tauri::AppHandle, key: String, id: String) -> Result<Vec<String>, String> {
    let game = scanned(&key).ok_or("not in the last scan")?;
    tauri::async_runtime::spawn_blocking(move || {
        // A missing icon is not worth refusing the game over; `game_icons_repair` retries it.
        if let Err(e) = crate::games::game_icon::save_icon(&app, &id, Some(&game.exe_path)) {
            log::warn!("[games] icon for {id} ({key}) not saved: {e}");
        }
        let mut folders =
            crate::games::game_install::resolve_folders(&game.name, game.steam_app_id, Some(&game.exe_path));
        if folders.is_empty() {
            folders.push(game.install_dir);
        }
        folders
    })
    .await
    .map_err(|e| e.to_string())
}

#[derive(serde::Deserialize)]
pub struct IconRepair {
    id: String,
    key: String,
}

/// Saves the missing icons of games added from a store scan. Games added before their icon could
/// be read had no retry, so their tags showed a placeholder for good. Keys only: the exe paths
/// come from the scan, never from the page.
#[tauri::command]
pub async fn game_icons_repair(app: tauri::AppHandle, games: Vec<IconRepair>) -> usize {
    use crate::games::game_icon::{has_icon, note_miss, recently_missed, save_icon};
    let todo: Vec<IconRepair> = games
        .into_iter()
        .take(MAX_GAMES)
        .filter(|g| !has_icon(&app, &g.id) && !recently_missed(&format!("repair:{}", g.id)))
        .collect();
    if todo.is_empty() {
        return 0;
    }
    tauri::async_runtime::spawn_blocking(move || {
        scan_shared();
        let mut saved = 0;
        for g in todo {
            let result = scanned(&g.key)
                .ok_or_else(|| "not found by the store scan".to_string())
                .and_then(|found| save_icon(&app, &g.id, Some(&found.exe_path)));
            match result {
                Ok(()) => saved += 1,
                Err(e) => {
                    log::warn!("[games] icon repair for {} ({}) failed: {e}", g.id, g.key);
                    note_miss(&format!("repair:{}", g.id));
                }
            }
        }
        if saved > 0 {
            crate::games::game_icon::announce_icon_cached(&app);
        }
        saved
    })
    .await
    .unwrap_or(0)
}

/// Icon for one entry of the last scan, looked up by key so the page never hands back a path to read.
#[tauri::command]
pub async fn game_installed_icon(key: String) -> Option<String> {
    let path = scanned(&key)?.exe_path;
    tauri::async_runtime::spawn_blocking(move || {
        crate::games::game_icon::extract_png(&path, crate::games::game_icon::PICKER_ICON_PX)
            .map(|png| crate::games::game_icon::png_data_url(&png))
    })
    .await
    .ok()
    .flatten()
}
