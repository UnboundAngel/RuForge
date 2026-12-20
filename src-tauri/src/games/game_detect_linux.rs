//! Linux side of game detection: the active window comes from `xprop` (X11 and XWayland), the
//! process behind it from `/proc`. Proton and Wine games run under a Wine loader, so their Windows
//! exe is read from the loader's command line. Without an active window (a native Wayland
//! session, no `xprop`) it falls back to scanning `/proc`, and a running game then counts as focused.

use std::process::{Command, Stdio};
use std::sync::Arc;
use std::time::Duration;

use tauri::{AppHandle, Manager};

use super::{GameDetectState, GameState, RunningWindow};
use crate::games::game_match::{exe_file_name, is_passthrough_exe, match_game, Candidate, GameRule};

const POLL_INTERVAL: Duration = Duration::from_millis(1500);
const MAX_PICKER_WINDOWS: usize = 200;

struct ActiveWindow {
    pid: u32,
    title: String,
}

struct Tracked {
    game_id: String,
    pid: u32,
    started: u64,
    session: u64,
}

struct Hit {
    game_id: String,
    pid: u32,
    started: u64,
}

enum Tick {
    Own,
    State(GameState),
}

fn xprop(args: &[&str]) -> Option<String> {
    let out = crate::no_console::HostEnv::host_env(&mut Command::new("xprop"))
        .args(args)
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .output()
        .ok()?;
    out.status.success().then(|| String::from_utf8_lossy(&out.stdout).into_owned())
}

/// Ids after the `#` in `_NET_ACTIVE_WINDOW(WINDOW): window id # 0x4a00007` or the client list;
/// `0x0` means no window.
fn parse_window_ids(text: &str) -> Vec<String> {
    let Some((_, ids)) = text.split_once('#') else {
        return Vec::new();
    };
    ids.split(',')
        .map(str::trim)
        .filter(|id| id.starts_with("0x") && u64::from_str_radix(&id[2..], 16).is_ok_and(|n| n != 0))
        .map(str::to_string)
        .collect()
}

fn prop_value<'a>(text: &'a str, name: &str) -> Option<&'a str> {
    text.lines().find_map(|line| {
        let rest = line.strip_prefix(name)?;
        rest.split_once(" = ").map(|(_, v)| v.trim())
    })
}

fn unquote(value: &str) -> String {
    let v = value.strip_prefix('"').and_then(|v| v.strip_suffix('"')).unwrap_or(value);
    v.replace("\\\"", "\"").replace("\\\\", "\\")
}

fn window_info(id: &str) -> Option<ActiveWindow> {
    let text = xprop(&["-id", id, "_NET_WM_PID", "_NET_WM_NAME", "WM_NAME"])?;
    let pid = prop_value(&text, "_NET_WM_PID")?.parse::<u32>().ok()?;
    let title = prop_value(&text, "_NET_WM_NAME")
        .or_else(|| prop_value(&text, "WM_NAME"))
        .map(unquote)
        .unwrap_or_default();
    Some(ActiveWindow { pid, title })
}

fn active_window() -> Option<ActiveWindow> {
    let text = xprop(&["-root", "_NET_ACTIVE_WINDOW"])?;
    window_info(parse_window_ids(&text).first()?)
}

/// Wine maps `/` to `Z:`; other drives live in a prefix this code cannot see, so they stay as written
/// and only exe-name rules can match them.
fn windows_arg_to_path(arg: &str) -> String {
    let b = arg.as_bytes();
    if b.len() >= 3 && b[0].eq_ignore_ascii_case(&b'z') && b[1] == b':' && b[2] == b'\\' {
        return arg[2..].replace('\\', "/");
    }
    arg.to_string()
}

fn wine_exe_arg(pid: u32) -> Option<String> {
    let raw = std::fs::read(format!("/proc/{pid}/cmdline")).ok()?;
    raw.split(|b| *b == 0)
        .map(String::from_utf8_lossy)
        .find(|arg| arg.to_ascii_lowercase().ends_with(".exe"))
        .map(|arg| windows_arg_to_path(&arg))
}

fn is_wine_loader(path: &str) -> bool {
    exe_file_name(path).starts_with("wine")
}

/// Image path of a process; for a Wine process, the Windows exe it runs.
fn process_path(pid: u32) -> Option<String> {
    let link = std::fs::read_link(format!("/proc/{pid}/exe")).ok()?;
    let path = link.to_string_lossy();
    let path = path.trim_end_matches(" (deleted)");
    if is_wine_loader(path) {
        if let Some(win) = wine_exe_arg(pid) {
            return Some(win);
        }
    }
    Some(path.to_string())
}

/// Field 22 of `/proc/<pid>/stat`, so a recycled pid is not mistaken for the game.
fn start_time(pid: u32) -> Option<u64> {
    let stat = std::fs::read_to_string(format!("/proc/{pid}/stat")).ok()?;
    let after_comm = &stat[stat.rfind(')')? + 1..];
    after_comm.split_whitespace().nth(19)?.parse().ok()
}

fn match_pid(rules: &[GameRule], pid: u32, title: &str) -> Option<Hit> {
    let path = process_path(pid)?;
    if is_passthrough_exe(exe_file_name(&path)) {
        return None;
    }
    let candidate = Candidate { path: &path, title, package_family: None };
    let rule = match_game(rules, &candidate)?;
    Some(Hit { game_id: rule.id.clone(), pid, started: start_time(pid).unwrap_or(0) })
}

fn proc_pids() -> Vec<u32> {
    let Ok(rd) = std::fs::read_dir("/proc") else {
        return Vec::new();
    };
    rd.flatten().filter_map(|e| e.file_name().to_str()?.parse().ok()).collect()
}

/// A running process of a listed game, preferring the one already tracked.
fn scan_running(rules: &[GameRule], own_pid: u32, prefer: Option<&str>) -> Option<Hit> {
    let mut first = None;
    for pid in proc_pids().into_iter().filter(|p| *p != own_pid) {
        let Some(hit) = match_pid(rules, pid, "") else {
            continue;
        };
        if prefer.is_none_or(|id| id == hit.game_id) {
            return Some(hit);
        }
        first.get_or_insert(hit);
    }
    first
}

fn alive(c: &Tracked) -> bool {
    start_time(c.pid).is_some_and(|t| t == c.started)
}

fn tick(own_pid: u32, rules: &[GameRule], current: &mut Option<Tracked>, sessions: &mut u64) -> Tick {
    let fg = active_window();
    let hit = match &fg {
        Some(w) if w.pid == own_pid => return Tick::Own,
        Some(w) => match_pid(rules, w.pid, &w.title),
        None => scan_running(rules, own_pid, current.as_ref().map(|c| c.game_id.as_str())),
    };
    let focused = hit.is_some();
    match hit {
        Some(h) => {
            let same = current.as_ref().is_some_and(|c| c.game_id == h.game_id && (c.pid == h.pid || alive(c)));
            if same {
                if let Some(c) = current.as_mut() {
                    c.pid = h.pid;
                    c.started = h.started;
                }
            } else {
                *sessions += 1;
                *current = Some(Tracked { game_id: h.game_id, pid: h.pid, started: h.started, session: *sessions });
            }
        }
        None => {
            if let Some(c) = current.as_ref() {
                if !rules.iter().any(|r| r.id == c.game_id) || !alive(c) {
                    *current = None;
                }
            }
        }
    }
    Tick::State(match current.as_ref() {
        Some(c) => GameState {
            game_id: Some(c.game_id.clone()),
            focused,
            exclusive_fullscreen: false,
            session: c.session,
            monitor: None,
            own_foreground: false,
        },
        None => GameState::default(),
    })
}

pub fn spawn_poller(app: AppHandle, generation: u64) {
    std::thread::Builder::new()
        .name("game-detect".into())
        .spawn(move || {
            let own_pid = std::process::id();
            let mut current: Option<Tracked> = None;
            let mut last = GameState::default();
            let mut sessions = 0u64;
            loop {
                let state = app.state::<GameDetectState>();
                if state.generation.load(std::sync::atomic::Ordering::SeqCst) != generation {
                    break;
                }
                let rules = state.rules.lock().map(|r| Arc::clone(&r)).unwrap_or_default();
                let next = match tick(own_pid, &rules, &mut current, &mut sessions) {
                    Tick::Own => GameState { own_foreground: true, ..last.clone() },
                    Tick::State(s) => s,
                };
                if next != last && state.publish_if_current(&app, generation, &next) {
                    last = next;
                }
                std::thread::sleep(POLL_INTERVAL);
            }
        })
        .ok();
}

/// Open windows of other apps, one per exe, for Settings > Games > Add game.
pub fn list_windows() -> Vec<RunningWindow> {
    let own_pid = std::process::id();
    let Some(text) = xprop(&["-root", "_NET_CLIENT_LIST"]) else {
        return Vec::new();
    };
    let mut out: Vec<RunningWindow> = Vec::new();
    for id in parse_window_ids(&text).iter().take(MAX_PICKER_WINDOWS) {
        let Some(w) = window_info(id).filter(|w| w.pid != own_pid) else {
            continue;
        };
        let Some(path) = process_path(w.pid) else {
            continue;
        };
        let exe = exe_file_name(&path).to_string();
        if exe.is_empty() || is_passthrough_exe(&exe) {
            continue;
        }
        if out.iter().any(|o| o.exe.eq_ignore_ascii_case(&exe)) {
            continue;
        }
        out.push(RunningWindow { exe, title: w.title, path, icon: None, package_family: None });
    }
    out.sort_by_key(|w| w.title.to_lowercase());
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn window_ids_skip_zero() {
        assert_eq!(parse_window_ids("_NET_ACTIVE_WINDOW(WINDOW): window id # 0x4a00007"), vec!["0x4a00007"]);
        assert!(parse_window_ids("_NET_ACTIVE_WINDOW(WINDOW): window id # 0x0").is_empty());
        assert_eq!(parse_window_ids("_NET_CLIENT_LIST(WINDOW): window id # 0x1, 0x2"), vec!["0x1", "0x2"]);
    }

    #[test]
    fn wine_paths() {
        assert_eq!(windows_arg_to_path(r"Z:\home\u\.steam\Game\Game.exe"), "/home/u/.steam/Game/Game.exe");
        assert_eq!(windows_arg_to_path(r"C:\Game\Game.exe"), r"C:\Game\Game.exe");
    }

    #[test]
    fn props() {
        let t = "_NET_WM_PID(CARDINAL) = 4242\n_NET_WM_NAME(UTF8_STRING) = \"Hades \\\"II\\\"\"\n";
        assert_eq!(prop_value(t, "_NET_WM_PID"), Some("4242"));
        assert_eq!(unquote(prop_value(t, "_NET_WM_NAME").unwrap()), "Hades \"II\"");
    }
}
