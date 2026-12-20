use tauri_plugin_shell::process::CommandChild;

/// Kill a Tauri shell sidecar and any child processes (yt-dlp spawns ffmpeg, and the
/// PyInstaller yt-dlp builds fork a second interpreter process).
pub fn kill_shell_child_tree(child: CommandChild) {
    let pid = child.pid();
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let _ = std::process::Command::new("taskkill")
            .args(["/T", "/F", "/PID", &pid.to_string()])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    }
    #[cfg(unix)]
    kill_tree(pid);
    let _ = child.kill();
}

/// `pid` is stopped before its children are listed, so it cannot fork one the snapshot misses.
#[cfg(unix)]
pub(crate) fn kill_tree(pid: u32) {
    signal(pid, libc::SIGSTOP);
    kill_descendants(pid);
    signal(pid, libc::SIGKILL);
}

/// Children are killed before their parent so a dying parent cannot reparent them to init.
#[cfg(unix)]
pub(crate) fn kill_descendants(pid: u32) {
    #[cfg(target_os = "linux")]
    for (child, stat) in child_stats(pid) {
        // Its zombie re-parents to RuForge once its parent dies too.
        adopted().insert((child, stat.start));
        kill_tree(child);
    }
    #[cfg(not(target_os = "linux"))]
    for child in child_pids(pid) {
        kill_tree(child);
    }
}

#[cfg(unix)]
fn signal(pid: u32, signo: libc::c_int) {
    // SAFETY: plain signal send; a stale pid only yields ESRCH.
    unsafe {
        libc::kill(pid as libc::pid_t, signo);
    }
}

/// Exit and signal sweep. RuForge is a child subreaper on Linux, so launches meant to outlive it
/// (a browser started by xdg-open, the codec install terminal) can end up as its children too.
/// Those run in their own process group and are spared. The download's own group is not one of
/// them: `process_group::kill_owned_groups` takes it.
#[cfg(target_os = "linux")]
pub(crate) fn kill_own_descendants() {
    // SAFETY: getpgrp cannot fail.
    let own_group = unsafe { libc::getpgrp() } as u32;
    for child in in_group(&child_stats(std::process::id()), own_group) {
        kill_tree(child);
    }
}

/// A pid plus its start time, which together never name two processes.
#[cfg(target_os = "linux")]
type ProcKey = (u32, u64);

/// Processes once seen below one of RuForge's children. If one re-parents to RuForge as subreaper,
/// no code in RuForge spawned it, so nothing waits on it and its zombie is the reaper's. Keyed with
/// the start time: a bare pid reused by a new direct child would hand that child's exit status to
/// the reaper.
#[cfg(target_os = "linux")]
fn adopted() -> std::sync::MutexGuard<'static, std::collections::BTreeSet<ProcKey>> {
    static ADOPTED: std::sync::Mutex<std::collections::BTreeSet<ProcKey>> =
        std::sync::Mutex::new(std::collections::BTreeSet::new());
    ADOPTED.lock().unwrap_or_else(|e| e.into_inner())
}

/// Reaps zombie children nobody in RuForge waits on: re-parented grandchildren and launches in
/// their own process group. Every other child was spawned by RuForge or a library that waits on
/// it, and reaping one of those would steal its exit status.
#[cfg(target_os = "linux")]
pub(crate) fn reap_detached_zombies() {
    let me = std::process::id();
    // SAFETY: getpgrp cannot fail.
    let own_group = unsafe { libc::getpgrp() } as u32;
    // Held until the reaping is done: a download leader leaves this set only as its waiter reaps it.
    let waited_leaders = crate::process_group::owned_groups();
    let all = all_stats();
    let mut adopted = adopted();
    // Bounds the set: a process that is gone never comes back under the same key.
    adopted.retain(|key| all.iter().any(|(p, s)| (*p, s.start) == *key));
    adopted.extend(below_children(&all, me));
    for key in reapable(&all, me, own_group, &adopted) {
        if waited_leaders.contains(&key.0) {
            continue;
        }
        // SAFETY: WNOHANG on a pid that is our zombie child; no status pointer is written.
        unsafe {
            libc::waitpid(key.0 as libc::pid_t, std::ptr::null_mut(), libc::WNOHANG);
        }
        adopted.remove(&key);
    }
}

#[cfg(target_os = "linux")]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Stat {
    state: u8,
    ppid: u32,
    pgrp: u32,
    start: u64,
}

#[cfg(target_os = "linux")]
fn in_group(children: &[(u32, Stat)], group: u32) -> Vec<u32> {
    children.iter().filter(|(_, s)| s.pgrp == group).map(|(pid, _)| *pid).collect()
}

/// Every descendant of `root` except its direct children.
#[cfg(target_os = "linux")]
fn below_children(all: &[(u32, Stat)], root: u32) -> Vec<ProcKey> {
    let mut parents: Vec<u32> = all.iter().filter(|(_, s)| s.ppid == root).map(|(p, _)| *p).collect();
    let mut out = Vec::new();
    // Bounded: a /proc snapshot read over time could in theory chain reused pids into a loop.
    for _ in 0..all.len() {
        if parents.is_empty() {
            break;
        }
        let next: Vec<ProcKey> = all
            .iter()
            .filter(|(_, s)| parents.contains(&s.ppid))
            .map(|(p, s)| (*p, s.start))
            .collect();
        out.extend(&next);
        parents = next.into_iter().map(|(p, _)| p).collect();
    }
    out
}

#[cfg(target_os = "linux")]
fn reapable(
    all: &[(u32, Stat)],
    me: u32,
    own_group: u32,
    adopted: &std::collections::BTreeSet<ProcKey>,
) -> Vec<ProcKey> {
    all.iter()
        .map(|(pid, s)| ((*pid, s.start), s))
        .filter(|(key, s)| {
            s.ppid == me && s.state == b'Z' && (s.pgrp != own_group || adopted.contains(key))
        })
        .map(|(key, _)| key)
        .collect()
}

#[cfg(target_os = "linux")]
fn all_stats() -> Vec<(u32, Stat)> {
    let Ok(entries) = std::fs::read_dir("/proc") else {
        return Vec::new();
    };
    entries
        .flatten()
        .filter_map(|e| e.file_name().to_str()?.parse::<u32>().ok())
        .filter_map(|pid| {
            let stat = std::fs::read_to_string(format!("/proc/{pid}/stat")).ok()?;
            Some((pid, parse_stat(&stat)?))
        })
        .collect()
}

#[cfg(target_os = "linux")]
fn child_stats(parent: u32) -> Vec<(u32, Stat)> {
    all_stats().into_iter().filter(|(_, s)| s.ppid == parent).collect()
}

#[cfg(all(test, target_os = "linux"))]
fn child_pids(parent: u32) -> Vec<u32> {
    child_stats(parent).into_iter().map(|(pid, _)| pid).collect()
}

/// `comm` in `/proc/<pid>/stat` may itself contain spaces and parentheses, so fields are
/// read after the last `)`.
#[cfg(target_os = "linux")]
fn parse_stat(stat: &str) -> Option<Stat> {
    let mut fields = stat[stat.rfind(')')? + 1..].split_whitespace();
    let state = *fields.next()?.as_bytes().first()?;
    let ppid = fields.next()?.parse().ok()?;
    let pgrp = fields.next()?.parse().ok()?;
    // Field 22; pgrp was field 5.
    let start = fields.nth(16)?.parse().ok()?;
    Some(Stat { state, ppid, pgrp, start })
}

#[cfg(all(unix, not(target_os = "linux")))]
fn child_pids(parent: u32) -> Vec<u32> {
    let Ok(out) = std::process::Command::new("pgrep")
        .args(["-P", &parent.to_string()])
        .output()
    else {
        return Vec::new();
    };
    String::from_utf8_lossy(&out.stdout)
        .lines()
        .filter_map(|l| l.trim().parse().ok())
        .collect()
}

/// Runs one `#[ignore]` test of this binary in its own process, for tests that change
/// process-wide state (subreaper, signal handlers). The test returns early unless `env` is set.
#[cfg(all(test, target_os = "linux"))]
pub(crate) fn ignored_test_process(test_path: &str, env: &str) -> std::process::Command {
    let filter = test_path.split_once("::").map_or(test_path, |(_, rest)| rest);
    let mut cmd = std::process::Command::new(std::env::current_exe().unwrap());
    cmd.args(["--ignored", "--exact", filter, "--nocapture", "--test-threads=1"]).env(env, "1");
    cmd
}

/// Running in the sense of not yet dead: a zombie only waits for its reaper.
#[cfg(all(test, target_os = "linux"))]
pub(crate) fn running(pid: u32) -> bool {
    std::fs::read_to_string(format!("/proc/{pid}/stat"))
        .ok()
        .and_then(|s| parse_stat(&s))
        .is_some_and(|s| s.state != b'Z')
}

#[cfg(all(test, target_os = "linux"))]
pub(crate) fn gone_within(pid: u32, wait: std::time::Duration) -> bool {
    let deadline = std::time::Instant::now() + wait;
    while std::time::Instant::now() < deadline {
        if !running(pid) {
            return true;
        }
        std::thread::sleep(std::time::Duration::from_millis(50));
    }
    false
}

#[cfg(all(test, target_os = "linux"))]
mod tests {
    use super::*;

    fn stat(state: u8, pgrp: u32) -> Stat {
        Stat { state, ppid: 1, pgrp, start: 0 }
    }

    /// Fields 6 to 21 are zeros, so only state, ppid, pgrp and starttime (field 22) vary.
    fn stat_line(comm: &str, state: char, ppid: u32, pgrp: u32, start: &str) -> String {
        format!("42 ({comm}) {state} {ppid} {pgrp} {} {start} 0 0", ["0"; 16].join(" "))
    }

    #[test]
    fn stat_survives_parens_and_spaces_in_comm() {
        let parsed = parse_stat(&stat_line("a) b (c", 'S', 7, 40, "123456"));
        assert_eq!(parsed, Some(Stat { state: b'S', ppid: 7, pgrp: 40, start: 123_456 }));
        let parsed = parse_stat(&stat_line("yt-dlp", 'Z', 1234, 42, "9"));
        assert_eq!(parsed, Some(Stat { state: b'Z', ppid: 1234, pgrp: 42, start: 9 }));
        assert_eq!(parse_stat("42 (cut) S 7 40 41 0"), None);
        assert_eq!(parse_stat(&stat_line("x", 'S', 7, 40, "nan")), None);
        assert_eq!(parse_stat("garbage"), None);
    }

    #[test]
    fn reads_this_process_start_time() {
        let own = std::fs::read_to_string("/proc/self/stat").unwrap();
        let field_22: u64 = own.rsplit_once(')').unwrap().1.split_whitespace().nth(19).unwrap().parse().unwrap();
        assert_eq!(parse_stat(&own).map(|s| s.start), Some(field_22));
    }

    #[test]
    fn sweep_spares_other_process_groups() {
        let kids = [(10, stat(b'S', 5)), (11, stat(b'S', 11)), (12, stat(b'Z', 5))];
        assert_eq!(in_group(&kids, 5), vec![10, 12]);
    }

    fn with_parent(ppid: u32, state: u8, pgrp: u32) -> Stat {
        Stat { state, ppid, pgrp, start: u64::from(ppid) * 100 }
    }

    #[test]
    fn finds_every_descendant_below_the_direct_children() {
        let all = [
            (10, with_parent(1, b'S', 1)),
            (20, with_parent(10, b'S', 1)),
            (30, with_parent(20, b'S', 1)),
            (40, with_parent(2, b'S', 1)),
        ];
        let mut below = below_children(&all, 1);
        below.sort();
        assert_eq!(below, vec![(20, 1000), (30, 2000)]);
    }

    #[test]
    fn reaps_only_zombies_nobody_waits_on() {
        let all = [
            (10, with_parent(1, b'Z', 5)),
            (11, with_parent(1, b'Z', 11)),
            (12, with_parent(1, b'S', 12)),
            (13, with_parent(1, b'Z', 5)),
            (14, with_parent(7, b'Z', 14)),
            (15, with_parent(1, b'Z', 5)),
        ];
        // 15 was adopted once, but the pid now belongs to a newer process a spawner waits on.
        let adopted = [(13, 100), (15, 1)].into_iter().collect();
        assert_eq!(reapable(&all, 1, 5, &adopted), vec![(11, 100), (13, 100)]);
    }

    #[test]
    fn own_group_child_is_swept_and_grouped_child_is_not() {
        use std::os::unix::process::CommandExt;
        let mut plain = std::process::Command::new("sleep").arg("30").spawn().unwrap();
        let mut grouped = std::process::Command::new("sleep").arg("30").process_group(0).spawn().unwrap();
        // SAFETY: getpgrp cannot fail.
        let own_group = unsafe { libc::getpgrp() } as u32;
        let targets = in_group(&child_stats(std::process::id()), own_group);
        let swept = (targets.contains(&plain.id()), targets.contains(&grouped.id()));
        for child in [&mut plain, &mut grouped] {
            let _ = child.kill();
            let _ = child.wait();
        }
        assert_eq!(swept, (true, false));
    }

    #[test]
    fn finds_spawned_child() {
        let mut child = std::process::Command::new("sleep").arg("30").spawn().unwrap();
        let me = std::process::id();
        assert!(child_pids(me).contains(&child.id()));
        let _ = child.kill();
        let _ = child.wait();
    }

    const REAPER_ENV: &str = "RF_PROCESS_TREE_REAPER";

    /// Subreaper state is process-wide, so the cancel path runs in a child test process.
    #[test]
    fn cancelled_grandchild_is_reaped_after_it_re_parents() {
        let out = ignored_test_process(concat!(module_path!(), "::reaper_process"), REAPER_ENV)
            .output()
            .unwrap();
        let text = String::from_utf8_lossy(&out.stdout);
        assert!(text.contains("reaped: true"), "reaper process said {text:?}");
    }

    #[test]
    #[ignore]
    fn reaper_process() {
        use std::time::Duration;
        if std::env::var_os(REAPER_ENV).is_none() {
            return;
        }
        let wait_for = |done: &dyn Fn() -> bool| {
            for _ in 0..100 {
                if done() {
                    return true;
                }
                std::thread::sleep(Duration::from_millis(50));
            }
            false
        };
        // SAFETY: plain prctl on this test process.
        unsafe { libc::prctl(libc::PR_SET_CHILD_SUBREAPER, 1 as libc::c_ulong, 0, 0, 0) };
        let me = std::process::id();
        let mut sh = std::process::Command::new("sh").args(["-c", "sleep 30 & wait"]).spawn().unwrap();
        let mut grandchild = 0;
        wait_for(&|| !child_pids(sh.id()).is_empty());
        if let Some(&pid) = child_pids(sh.id()).first() {
            grandchild = pid;
        }
        kill_tree(sh.id());
        let _ = sh.wait();
        let zombie_here = wait_for(&|| {
            child_stats(me).iter().any(|(p, s)| *p == grandchild && s.state == b'Z')
        });
        reap_detached_zombies();
        let gone = !std::path::Path::new(&format!("/proc/{grandchild}")).exists();
        println!("reaped: {}", grandchild != 0 && zombie_here && gone);
    }
}
