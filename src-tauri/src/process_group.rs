//! Linux spawn for the download child. The shell plugin cannot arm a parent-death signal, so a
//! crashed or SIGKILLed RuForge left yt-dlp downloading headless into `.part` files the next
//! launch then collided with. The child also leads its own process group, so cancel and the exit
//! sweep take yt-dlp, ffmpeg and deno with one signal that a fork in flight cannot outrun.
//!
//! Events match `tauri_plugin_shell::process::Command::spawn` (same line splitting, Terminated
//! after the last line), so the download loop reads both the same way.

use std::collections::BTreeSet;
use std::io::{BufReader, Read};
use std::os::unix::process::{CommandExt, ExitStatusExt};
use std::process::{Child, Command, ExitStatus, Stdio};
use std::sync::{Mutex, MutexGuard};
use std::thread::JoinHandle;

use tauri::async_runtime::{channel, Receiver, Sender};
use tauri_plugin_shell::process::{CommandEvent, TerminatedPayload};

use crate::child_job::DieWithParent;

/// Leaders of groups RuForge still has to wait on. The zombie reaper skips them, and a group is
/// only signalled while its leader is listed: once the leader is reaped its pgid may be reused.
pub(crate) fn owned_groups() -> MutexGuard<'static, BTreeSet<u32>> {
    static OWNED: Mutex<BTreeSet<u32>> = Mutex::new(BTreeSet::new());
    OWNED.lock().unwrap_or_else(|e| e.into_inner())
}

pub struct GroupChild {
    pgid: u32,
}

impl GroupChild {
    pub fn kill(self) {
        if owned_groups().contains(&self.pgid) {
            signal_group(self.pgid);
        }
    }
}

fn signal_group(pgid: u32) {
    // SAFETY: plain signal send to a group whose leader is listed, so not yet reaped.
    unsafe {
        libc::kill(-(pgid as libc::pid_t), libc::SIGKILL);
    }
}

/// Exit sweep: these groups sit outside RuForge's own, which `kill_own_descendants` spares.
pub(crate) fn kill_owned_groups() {
    for &pgid in owned_groups().iter() {
        signal_group(pgid);
    }
}

/// Only call from an async task or the main thread (see `DieWithParent`).
pub fn spawn_with_events(
    cmd: impl Into<Command>,
) -> std::io::Result<(Receiver<CommandEvent>, GroupChild)> {
    let mut cmd = cmd.into();
    cmd.stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .process_group(0)
        .die_with_parent();
    let mut child = {
        // Listed before the reaper can see it: a leader that exits at once is still ours to wait on.
        let mut owned = owned_groups();
        let child = cmd.spawn()?;
        owned.insert(child.id());
        child
    };
    let pgid = child.id();
    let (tx, rx) = channel(1);
    let readers = [
        child.stdout.take().map(|out| read_lines(out, tx.clone(), CommandEvent::Stdout)),
        child.stderr.take().map(|err| read_lines(err, tx.clone(), CommandEvent::Stderr)),
    ];
    std::thread::spawn(move || {
        let status = reap(child, pgid);
        for reader in readers.into_iter().flatten() {
            let _ = reader.join();
        }
        let event = match status {
            Ok(status) => CommandEvent::Terminated(TerminatedPayload {
                code: status.code(),
                signal: status.signal(),
            }),
            Err(e) => CommandEvent::Error(e.to_string()),
        };
        let _ = tx.blocking_send(event);
    });
    Ok((rx, GroupChild { pgid }))
}

/// Keeps draining after the receiver is gone, as the shell plugin does: a full pipe would stall
/// the child.
fn read_lines<R: Read + Send + 'static>(
    pipe: R,
    tx: Sender<CommandEvent>,
    wrap: fn(Vec<u8>) -> CommandEvent,
) -> JoinHandle<()> {
    std::thread::spawn(move || {
        let mut reader = BufReader::new(pipe);
        loop {
            let mut line = Vec::new();
            match tauri::utils::io::read_line(&mut reader, &mut line) {
                Ok(0) => break,
                Ok(_) => {
                    let _ = tx.blocking_send(wrap(line));
                }
                Err(e) => {
                    let _ = tx.blocking_send(CommandEvent::Error(e.to_string()));
                    break;
                }
            }
        }
    })
}

/// Waits without reaping first, so the leader leaves `owned_groups` in the same locked step that
/// frees its pid.
fn reap(mut child: Child, pgid: u32) -> std::io::Result<ExitStatus> {
    loop {
        // SAFETY: zeroed siginfo is valid; waitid only writes into it.
        let mut info: libc::siginfo_t = unsafe { std::mem::zeroed() };
        // SAFETY: P_PID wait on our own child with a valid siginfo pointer.
        let rc = unsafe {
            libc::waitid(libc::P_PID, pgid as libc::id_t, &mut info, libc::WEXITED | libc::WNOWAIT)
        };
        if rc == 0 || std::io::Error::last_os_error().kind() != std::io::ErrorKind::Interrupted {
            break;
        }
    }
    let mut owned = owned_groups();
    let status = child.wait();
    owned.remove(&pgid);
    status
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::process_tree::gone_within;
    use std::time::Duration;

    fn events_until_end(rx: &mut Receiver<CommandEvent>) -> Vec<CommandEvent> {
        let mut out = Vec::new();
        while let Some(event) = rx.blocking_recv() {
            out.push(event);
        }
        out
    }

    fn sh(script: &str) -> Command {
        let mut cmd = Command::new("sh");
        cmd.args(["-c", script]);
        cmd
    }

    #[test]
    fn output_and_exit_arrive_like_the_shell_plugin() {
        let (mut rx, child) = spawn_with_events(sh("echo out; echo err >&2; exit 3")).unwrap();
        let pgid = child.pgid;
        let events = events_until_end(&mut rx);
        let stdout: Vec<&[u8]> = events
            .iter()
            .filter_map(|e| if let CommandEvent::Stdout(b) = e { Some(&b[..]) } else { None })
            .collect();
        let stderr: Vec<&[u8]> = events
            .iter()
            .filter_map(|e| if let CommandEvent::Stderr(b) = e { Some(&b[..]) } else { None })
            .collect();
        assert_eq!(stdout, [b"out\n"]);
        assert_eq!(stderr, [b"err\n"]);
        let Some(CommandEvent::Terminated(end)) = events.last() else {
            panic!("last event was not Terminated: {events:?}");
        };
        assert_eq!((end.code, end.signal), (Some(3), None));
        assert!(!owned_groups().contains(&pgid), "reaped leader still listed");
    }

    #[test]
    fn kill_takes_the_whole_group() {
        let (mut rx, child) = spawn_with_events(sh("sleep 30 & echo $!; wait")).unwrap();
        let leader = child.pgid;
        let Some(CommandEvent::Stdout(line)) = rx.blocking_recv() else {
            panic!("no grandchild pid");
        };
        let grandchild: u32 = String::from_utf8_lossy(&line).trim().parse().unwrap();
        let stat = std::fs::read_to_string(format!("/proc/{grandchild}/stat")).unwrap();
        let pgrp: u32 = stat.rsplit_once(')').unwrap().1.split_whitespace().nth(2).unwrap().parse().unwrap();
        assert_eq!(pgrp, leader, "grandchild left the download's group");

        child.kill();
        let events = events_until_end(&mut rx);
        let Some(CommandEvent::Terminated(end)) = events.last() else {
            panic!("last event was not Terminated: {events:?}");
        };
        assert_eq!(end.signal, Some(libc::SIGKILL));
        assert!(gone_within(grandchild, Duration::from_secs(5)), "grandchild {grandchild} survived");
    }
}
