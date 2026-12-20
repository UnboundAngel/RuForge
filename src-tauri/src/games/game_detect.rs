//! Game detection: polls the foreground window while detection is on and at least one game is
//! enabled. Exe names, titles and the game list never ride on an event; the state sits in the
//! `game-state` mailbox slot and windows get an empty ping.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

use serde::Serialize;
use tauri::{AppHandle, State};

use crate::games::game_match::GameRule;

pub const GAME_STATE_EVENT: &str = "game-state-changed";

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct MonitorRect {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameState {
    /// The game seen last, while its process is still alive. Stays set after alt-tabbing out.
    pub game_id: Option<String>,
    pub focused: bool,
    pub exclusive_fullscreen: bool,
    /// Changes every time the game is launched again, so per-session warnings can reset.
    pub session: u64,
    /// Physical bounds of the monitor the game window was last on.
    pub monitor: Option<MonitorRect>,
    /// A RuForge window is in front. The rest of the state is left as it was, since clicking the
    /// mini player or the main window does not count as leaving the game.
    pub own_foreground: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct RunningWindow {
    pub exe: String,
    pub title: String,
    /// Full exe path, so Add game can cache the icon under the new game's id.
    pub path: String,
    /// PNG data URL, or None when the program has no icon.
    pub icon: Option<String>,
    /// Package family name for Xbox app and Store games; installs move, the package does not.
    #[serde(rename = "packageFamily")]
    pub package_family: Option<String>,
}

#[derive(Default)]
pub struct GameDetectState {
    rules: Mutex<Arc<Vec<GameRule>>>,
    running: Mutex<bool>,
    /// A poller thread exits as soon as this no longer equals the value it started with.
    generation: AtomicU64,
    /// Held while a poller checks its generation and publishes, and while turning detection off
    /// publishes the cleared state. A poller that lost the race to the bump can never publish after
    /// the clear.
    publish_lock: Mutex<()>,
}

impl GameDetectState {
    #[cfg_attr(not(windows), allow(dead_code))]
    /// Publishes `state` unless a newer generation has taken over since `generation` started.
    fn publish_if_current(&self, app: &AppHandle, generation: u64, state: &GameState) -> bool {
        let Ok(_guard) = self.publish_lock.lock() else {
            return false;
        };
        if self.generation.load(Ordering::SeqCst) != generation {
            return false;
        }
        publish(app, state);
        true
    }
}

#[tauri::command]
pub fn game_detect_configure(
    app: AppHandle,
    state: State<'_, GameDetectState>,
    enabled: bool,
    games: Vec<GameRule>,
) -> Result<(), String> {
    let active = enabled && !games.is_empty();
    let mut games = games;
    for game in &mut games {
        game.prepare();
    }
    *state.rules.lock().map_err(|e| e.to_string())? = Arc::new(games);
    let mut running = state.running.lock().map_err(|e| e.to_string())?;
    if active && !*running {
        *running = true;
        let generation = state.generation.fetch_add(1, Ordering::SeqCst) + 1;
        imp::spawn_poller(app, generation);
    } else if !active && *running {
        *running = false;
        state.generation.fetch_add(1, Ordering::SeqCst);
        let _guard = state.publish_lock.lock().map_err(|e| e.to_string())?;
        publish(&app, &GameState::default());
    }
    Ok(())
}

/// Visible top-level windows of other apps, one per exe, for Settings > Games > Add game.
#[tauri::command]
pub async fn game_detect_list_windows() -> Result<Vec<RunningWindow>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let mut windows = imp::list_windows();
        for w in &mut windows {
            w.icon = crate::games::game_icon::extract_png(&w.path, crate::games::game_icon::PICKER_ICON_PX)
                .map(|png| crate::games::game_icon::png_data_url(&png));
        }
        windows
    })
    .await
    .map_err(|e| e.to_string())
}

fn publish(app: &AppHandle, state: &GameState) {
    use tauri::{Emitter, EventTarget, Manager};
    let Ok(payload) = serde_json::to_value(state) else {
        return;
    };
    let mailbox = app.state::<crate::commands::private_mailbox::PrivateMailbox>();
    if mailbox.put("game-state", payload).is_err() {
        return;
    }
    for label in ["main", "mini"] {
        let _ = app.emit_to(EventTarget::webview_window(label), GAME_STATE_EVENT, ());
    }
}

#[cfg(windows)]
mod imp {
    use std::collections::HashMap;
    use std::ffi::c_void;
    use std::sync::Arc;
    use std::time::{Duration, Instant};

    use tauri::{AppHandle, Manager};
    use windows::core::{BOOL, PWSTR};
    use windows::Win32::Foundation::{
        CloseHandle, ERROR_SUCCESS, FILETIME, HANDLE, HWND, LPARAM, WAIT_TIMEOUT,
    };
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    use windows::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
    };
    use windows::Win32::Storage::Packaging::Appx::GetPackageFamilyName;
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };
    use windows::Win32::System::Threading::{
        GetExitCodeProcess, GetProcessTimes, OpenProcess, QueryFullProcessImageNameW,
        WaitForSingleObject, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
        PROCESS_SYNCHRONIZE,
    };
    use windows::Win32::UI::Shell::{SHQueryUserNotificationState, QUNS_RUNNING_D3D_FULL_SCREEN};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumChildWindows, EnumWindows, GetForegroundWindow, GetWindow, GetWindowLongW,
        GetWindowTextW, GetWindowThreadProcessId, IsWindowVisible, GWL_EXSTYLE, GW_OWNER,
        WS_EX_TOOLWINDOW,
    };

    use super::{GameDetectState, GameState, MonitorRect, RunningWindow};
    use crate::games::game_match::{exe_file_name, is_passthrough_exe, match_game, Candidate};

    const POLL_INTERVAL: Duration = Duration::from_millis(1500);
    /// Without a process handle, how often the (expensive) snapshot liveness check may run.
    const SNAPSHOT_RECHECK: Duration = Duration::from_secs(6);
    const BLOCKED_NAME_TTL: Duration = Duration::from_secs(30);
    /// UWP apps sit inside a frame window owned by this host; the game is a child window.
    const UWP_FRAME_HOST: &str = "ApplicationFrameHost.exe";

    /// What a process is, looked up once per (pid, creation time) so a steady tick costs two calls.
    #[derive(Clone)]
    struct Ident {
        path: String,
        package_family: Option<String>,
        /// Process creation time; 0 when it could not be read.
        created: u64,
    }

    type IdentCache = HashMap<(u32, u64), Ident>;

    /// An open handle to the tracked process. Windows cannot reuse the pid while it is held, and
    /// asking it whether the process ended costs one call instead of a process snapshot.
    struct ProcHandle {
        raw: HANDLE,
        /// False when the process only granted query rights; liveness then reads the exit code.
        waitable: bool,
    }

    impl ProcHandle {
        /// Refuses a process whose creation time differs from `created`, so a pid that was recycled
        /// between the lookup and this call is not mistaken for the game.
        fn open(pid: u32, created: u64) -> Option<Self> {
            let (raw, waitable) = unsafe {
                match OpenProcess(
                    PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_SYNCHRONIZE,
                    false,
                    pid,
                ) {
                    Ok(h) => (h, true),
                    Err(_) => (OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?, false),
                }
            };
            let handle = Self { raw, waitable };
            if created != 0 && creation_key(raw) != created {
                return None;
            }
            Some(handle)
        }

        fn alive(&self) -> bool {
            unsafe {
                if self.waitable {
                    return WaitForSingleObject(self.raw, 0) == WAIT_TIMEOUT;
                }
                const STILL_ACTIVE: u32 = 259;
                let mut code = 0u32;
                GetExitCodeProcess(self.raw, &mut code).map_or(true, |_| code == STILL_ACTIVE)
            }
        }
    }

    impl Drop for ProcHandle {
        fn drop(&mut self) {
            unsafe {
                let _ = CloseHandle(self.raw);
            }
        }
    }

    struct Tracked {
        game_id: String,
        pid: u32,
        exe: String,
        path: String,
        session: u64,
        monitor: Option<MonitorRect>,
        handle: Option<ProcHandle>,
        /// Last ToolHelp liveness check, used only when no handle could be opened.
        snapshot_checked: Instant,
    }

    impl Tracked {
        fn attach(&mut self, pid: u32, exe: String, path: String, created: u64) {
            self.pid = pid;
            self.exe = exe;
            self.path = path;
            self.handle = ProcHandle::open(pid, created);
            self.snapshot_checked = Instant::now();
        }

        fn alive(&mut self) -> bool {
            if let Some(handle) = &self.handle {
                return handle.alive();
            }
            if self.snapshot_checked.elapsed() < SNAPSHOT_RECHECK {
                return true;
            }
            self.snapshot_checked = Instant::now();
            process_alive(self.pid, &self.exe)
        }
    }

    /// The last pid whose path Windows refused, with the name ToolHelp gave for it.
    type BlockedName = Option<(u32, String, Instant)>;

    fn blocked_name(pid: u32, cache: &mut BlockedName) -> Option<String> {
        if let Some((cached_pid, name, at)) = cache.as_ref() {
            if *cached_pid == pid && at.elapsed() < BLOCKED_NAME_TTL {
                return Some(name.clone());
            }
        }
        let name = toolhelp_exe_name(pid).ok().flatten()?;
        *cache = Some((pid, name.clone(), Instant::now()));
        Some(name)
    }

    pub fn spawn_poller(app: AppHandle, generation: u64) {
        std::thread::Builder::new()
            .name("game-detect".into())
            .spawn(move || {
                let own_pid = std::process::id();
                let mut current: Option<Tracked> = None;
                let mut last = GameState::default();
                let mut sessions = 0u64;
                let mut icon_checked = std::collections::HashSet::<String>::new();
                let mut cache = IdentCache::new();
                let mut blocked = BlockedName::None;
                loop {
                    let state = app.state::<GameDetectState>();
                    if state.generation.load(std::sync::atomic::Ordering::SeqCst) != generation {
                        break;
                    }
                    let rules = state.rules.lock().map(|r| Arc::clone(&r)).unwrap_or_default();
                    let next = match tick(
                        own_pid,
                        &rules,
                        &mut current,
                        &mut sessions,
                        &mut cache,
                        &mut blocked,
                    ) {
                        Tick::Skip => None,
                        Tick::Own => Some(GameState {
                            own_foreground: true,
                            ..last.clone()
                        }),
                        Tick::State(s) => Some(s),
                    };
                    // Built-ins have no known path until the game runs once; cache its icon then,
                    // off this thread because the lookup scans drives and calls into the shell.
                    if let Some(c) = current.as_ref() {
                        if icon_checked.insert(c.game_id.clone())
                            && !crate::games::game_icon::has_icon(&app, &c.game_id)
                        {
                            crate::games::game_icon::save_icon_in_background(
                                app.clone(),
                                c.game_id.clone(),
                                c.path.clone(),
                            );
                        }
                    }
                    if let Some(next) = next {
                        if next != last && state.publish_if_current(&app, generation, &next) {
                            last = next;
                        }
                    }
                    std::thread::sleep(POLL_INTERVAL);
                }
            })
            .ok();
    }

    enum Tick {
        /// No foreground window (mid alt-tab) or it could not be read: keep the previous state.
        Skip,
        Own,
        State(GameState),
    }

    fn tick(
        own_pid: u32,
        rules: &[crate::games::game_match::GameRule],
        current: &mut Option<Tracked>,
        sessions: &mut u64,
        cache: &mut IdentCache,
        blocked: &mut BlockedName,
    ) -> Tick {
        let fg = unsafe { GetForegroundWindow() };
        if fg.0.is_null() {
            return Tick::Skip;
        }
        let pid = window_pid(fg);
        if pid == 0 {
            return Tick::Skip;
        }
        if pid == own_pid {
            return Tick::Own;
        }
        let Some((pid, ident)) = resolve_process(fg, pid, cache).or_else(|| {
            // Anti-cheat or an elevated game can refuse the path; the name from ToolHelp still
            // lets exe rules work.
            let name = blocked_name(pid, blocked)?;
            Some((
                pid,
                Ident {
                    path: name,
                    package_family: None,
                    created: 0,
                },
            ))
        }) else {
            return Tick::Skip;
        };
        let path = ident.path.clone();
        let exe = exe_file_name(&path).to_string();
        if is_passthrough_exe(&exe) {
            return Tick::Skip;
        }
        let title = window_title(fg);
        let candidate = Candidate {
            path: &path,
            title: &title,
            package_family: ident.package_family.as_deref(),
        };

        let mut focused = false;
        let mut exclusive_fullscreen = false;
        if let Some(rule) = match_game(rules, &candidate) {
            // A game can hand focus between its own processes (launcher stub, then the real exe)
            // without being a new launch, so the old pid being alive keeps the session.
            let same = current
                .as_mut()
                .is_some_and(|c| c.game_id == rule.id && (c.pid == pid || c.alive()));
            if same {
                if let Some(c) = current.as_mut().filter(|c| c.pid != pid) {
                    c.attach(pid, exe.clone(), path, ident.created);
                }
            } else {
                *sessions += 1;
                let mut tracked = Tracked {
                    game_id: rule.id.clone(),
                    pid: 0,
                    exe: String::new(),
                    path: String::new(),
                    session: *sessions,
                    monitor: None,
                    handle: None,
                    snapshot_checked: Instant::now(),
                };
                tracked.attach(pid, exe.clone(), path, ident.created);
                *current = Some(tracked);
            }
            if let Some(c) = current.as_mut() {
                c.monitor = monitor_rect(fg).or(c.monitor);
            }
            focused = true;
            exclusive_fullscreen = matches!(
                unsafe { SHQueryUserNotificationState() },
                Ok(s) if s == QUNS_RUNNING_D3D_FULL_SCREEN
            );
        } else if let Some(c) = current.as_mut() {
            let still_listed = rules.iter().any(|r| r.id == c.game_id);
            if !still_listed || !c.alive() {
                *current = None;
            }
        }

        Tick::State(match current.as_ref() {
            Some(c) => GameState {
                game_id: Some(c.game_id.clone()),
                focused,
                exclusive_fullscreen,
                session: c.session,
                monitor: c.monitor,
                own_foreground: false,
            },
            None => GameState::default(),
        })
    }

    fn window_pid(hwnd: HWND) -> u32 {
        let mut pid = 0u32;
        unsafe { GetWindowThreadProcessId(hwnd, Some(&mut pid)) };
        pid
    }

    fn window_title(hwnd: HWND) -> String {
        let mut buf = [0u16; 512];
        let len = unsafe { GetWindowTextW(hwnd, &mut buf) };
        String::from_utf16_lossy(&buf[..len.max(0) as usize])
    }

    fn creation_key(handle: HANDLE) -> u64 {
        let (mut created, mut exited, mut kernel, mut user) = (
            FILETIME::default(),
            FILETIME::default(),
            FILETIME::default(),
            FILETIME::default(),
        );
        let ok = unsafe { GetProcessTimes(handle, &mut created, &mut exited, &mut kernel, &mut user) };
        if ok.is_err() {
            return 0;
        }
        (u64::from(created.dwHighDateTime) << 32) | u64::from(created.dwLowDateTime)
    }

    fn package_family(handle: HANDLE) -> Option<String> {
        let mut buf = [0u16; 128];
        let mut len = buf.len() as u32;
        let rc = unsafe { GetPackageFamilyName(handle, &mut len, Some(PWSTR(buf.as_mut_ptr()))) };
        if rc != ERROR_SUCCESS || len < 2 {
            return None;
        }
        Some(String::from_utf16_lossy(&buf[..len as usize - 1]))
    }

    /// Only ever asks for PROCESS_QUERY_LIMITED_INFORMATION: anti-cheat strips the stronger rights
    /// from game handles but leaves this one.
    fn process_ident(pid: u32, cache: &mut IdentCache) -> Option<Ident> {
        unsafe {
            let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
            let key = creation_key(handle);
            if key != 0 {
                if let Some(hit) = cache.get(&(pid, key)) {
                    let _ = CloseHandle(handle);
                    return Some(hit.clone());
                }            }
            let mut buf = [0u16; 1024];
            let mut size = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(
                handle,
                PROCESS_NAME_WIN32,
                PWSTR(buf.as_mut_ptr()),
                &mut size,
            )
            .is_ok();
            let package = if ok { package_family(handle) } else { None };
            let _ = CloseHandle(handle);
            if !ok {
                return None;
            }
            let ident = Ident {
                path: String::from_utf16_lossy(&buf[..size as usize]),
                package_family: package,
                created: key,
            };
            if key != 0 {
                if cache.len() >= 128 {
                    cache.clear();
                }
                cache.insert((pid, key), ident.clone());
            }
            Some(ident)
        }
    }

    /// Pid and identity behind a top-level window, looking through the UWP frame host.
    fn resolve_process(hwnd: HWND, pid: u32, cache: &mut IdentCache) -> Option<(u32, Ident)> {
        let ident = process_ident(pid, cache)?;
        if !exe_file_name(&ident.path).eq_ignore_ascii_case(UWP_FRAME_HOST) {
            return Some((pid, ident));
        }
        let mut probe = (pid, 0u32);
        unsafe extern "system" fn find_child(child: HWND, lparam: LPARAM) -> BOOL {
            let probe = &mut *(lparam.0 as *mut (u32, u32));
            let mut child_pid = 0u32;
            GetWindowThreadProcessId(child, Some(&mut child_pid));
            if child_pid != 0 && child_pid != probe.0 {
                probe.1 = child_pid;
                return BOOL(0);
            }
            BOOL(1)
        }
        unsafe {
            let _ = EnumChildWindows(
                Some(hwnd),
                Some(find_child),
                LPARAM(&mut probe as *mut (u32, u32) as isize),
            );
        }
        if probe.1 == 0 {
            return Some((pid, ident));
        }
        Some((probe.1, process_ident(probe.1, cache)?))
    }

    fn monitor_rect(hwnd: HWND) -> Option<MonitorRect> {
        let hmon = unsafe { MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST) };
        if hmon.is_invalid() {
            return None;
        }
        let mut info = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        if !unsafe { GetMonitorInfoW(hmon, &mut info) }.as_bool() {
            return None;
        }
        let rc = info.rcMonitor;
        Some(MonitorRect {
            x: rc.left,
            y: rc.top,
            width: rc.right - rc.left,
            height: rc.bottom - rc.top,
        })
    }

    /// Exe name of `pid` from a ToolHelp snapshot. Err means the snapshot itself failed.
    fn toolhelp_exe_name(pid: u32) -> Result<Option<String>, ()> {
        unsafe {
            let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
                return Err(());
            };
            let mut entry = PROCESSENTRY32W {
                dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
                ..Default::default()
            };
            let mut found = None;
            let mut ok = Process32FirstW(snap, &mut entry).is_ok();
            while ok {
                if entry.th32ProcessID == pid {
                    let len = entry
                        .szExeFile
                        .iter()
                        .position(|&c| c == 0)
                        .unwrap_or(entry.szExeFile.len());
                    found = Some(String::from_utf16_lossy(&entry.szExeFile[..len]));
                    break;
                }
                ok = Process32NextW(snap, &mut entry).is_ok();
            }
            let _ = CloseHandle(snap);
            Ok(found)
        }
    }

    /// The exe check guards against Windows handing the pid to a new process after the game exits.
    fn process_alive(pid: u32, exe: &str) -> bool {
        match toolhelp_exe_name(pid) {
            Err(()) => true,
            Ok(None) => false,
            Ok(Some(name)) => name.eq_ignore_ascii_case(exe),
        }
    }

    fn is_cloaked(hwnd: HWND) -> bool {
        let mut cloaked = 0u32;
        unsafe {
            DwmGetWindowAttribute(
                hwnd,
                DWMWA_CLOAKED,
                &mut cloaked as *mut u32 as *mut c_void,
                std::mem::size_of::<u32>() as u32,
            )
            .is_ok()
                && cloaked != 0
        }
    }

    fn is_app_window(hwnd: HWND) -> bool {
        unsafe {
            if !IsWindowVisible(hwnd).as_bool() {
                return false;
            }
            if GetWindow(hwnd, GW_OWNER).is_ok_and(|o| !o.0.is_null()) {
                return false;
            }
            if (GetWindowLongW(hwnd, GWL_EXSTYLE) as u32) & WS_EX_TOOLWINDOW.0 != 0 {
                return false;
            }
        }
        !is_cloaked(hwnd)
    }

    pub fn list_windows() -> Vec<RunningWindow> {
        let mut hwnds: Vec<HWND> = Vec::new();
        unsafe extern "system" fn collect(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let list = &mut *(lparam.0 as *mut Vec<HWND>);
            list.push(hwnd);
            BOOL(1)
        }
        unsafe {
            let _ = EnumWindows(Some(collect), LPARAM(&mut hwnds as *mut Vec<HWND> as isize));
        }

        let own_pid = std::process::id();
        let mut cache = IdentCache::new();
        let mut out: Vec<RunningWindow> = Vec::new();
        for hwnd in hwnds {
            if !is_app_window(hwnd) {
                continue;
            }
            let title = window_title(hwnd);
            if title.trim().is_empty() || title == "Program Manager" {
                continue;
            }
            let pid = window_pid(hwnd);
            if pid == 0 || pid == own_pid {
                continue;
            }
            let Some((_, ident)) = resolve_process(hwnd, pid, &mut cache) else {
                continue;
            };
            let path = ident.path;
            let exe = exe_file_name(&path).to_string();
            if out.iter().any(|w| w.exe.eq_ignore_ascii_case(&exe)) {
                continue;
            }
            out.push(RunningWindow {
                exe,
                title,
                path,
                icon: None,
                package_family: ident.package_family,
            });
        }
        out.sort_by_key(|w| w.title.to_lowercase());
        out
    }
}

#[cfg(target_os = "linux")]
#[path = "game_detect_linux.rs"]
mod imp;

#[cfg(not(any(windows, target_os = "linux")))]
mod imp {
    use tauri::AppHandle;

    use super::RunningWindow;

    pub fn spawn_poller(_app: AppHandle, _generation: u64) {}

    pub fn list_windows() -> Vec<RunningWindow> {
        Vec::new()
    }
}
