//! SIGTERM (logout, `kill`), SIGHUP (closed terminal) and SIGINT (Ctrl+C in dev) used to end
//! RuForge without the exit sweep, leaving yt-dlp and ffmpeg running. The handler only writes the
//! signal number to a pipe; a dedicated thread runs the sweep and then dies by the same signal,
//! so the parent still sees how RuForge ended. Nothing is masked, so no child inherits a blocked
//! signal. SIGQUIT keeps its default: it asks for a core dump of the state at that moment.
//!
//! RuForge is also a child subreaper: when a PyInstaller yt-dlp dies before its ffmpeg, the
//! ffmpeg re-parents to RuForge instead of init and the sweep still reaches it.

use std::sync::atomic::{AtomicI32, Ordering};

const HANDLED: [libc::c_int; 3] = [libc::SIGTERM, libc::SIGHUP, libc::SIGINT];
/// Zombies of detached launches are reaped on a timer: SIGCHLD belongs to tokio and GLib.
const REAP_EVERY_MS: libc::c_int = 60_000;

static WAKE_FD: AtomicI32 = AtomicI32::new(-1);
static OWNER_PID: AtomicI32 = AtomicI32::new(0);

pub fn install() {
    let mut fds = [0 as libc::c_int; 2];
    // SAFETY: pipe2 writes two fds into a local array.
    if unsafe { libc::pipe2(fds.as_mut_ptr(), libc::O_CLOEXEC | libc::O_NONBLOCK) } != 0 {
        return;
    }
    let [read_fd, write_fd] = fds;
    WAKE_FD.store(write_fd, Ordering::SeqCst);
    // SAFETY: getpid cannot fail.
    OWNER_PID.store(unsafe { libc::getpid() }, Ordering::SeqCst);
    let watcher = std::thread::Builder::new()
        .name("rf-signals".into())
        .spawn(move || watch(read_fd));
    if watcher.is_err() {
        return;
    }
    // Only with the watcher running, since it reaps what re-parents here.
    // SAFETY: plain prctl on the calling process.
    unsafe {
        libc::prctl(libc::PR_SET_CHILD_SUBREAPER, 1 as libc::c_ulong, 0, 0, 0);
    }
    for signo in HANDLED {
        catch(signo);
    }
}

/// A signal ignored at launch (`nohup`, a background job) stays ignored, as shells expect.
fn catch(signo: libc::c_int) {
    // SAFETY: sigaction with zeroed, then filled structs; the handler is async-signal-safe.
    unsafe {
        let mut old: libc::sigaction = std::mem::zeroed();
        if libc::sigaction(signo, std::ptr::null(), &mut old) != 0
            || old.sa_sigaction == libc::SIG_IGN
        {
            return;
        }
        let mut action: libc::sigaction = std::mem::zeroed();
        action.sa_sigaction = on_signal as extern "C" fn(libc::c_int) as libc::sighandler_t;
        action.sa_flags = libc::SA_RESTART;
        libc::sigemptyset(&mut action.sa_mask);
        libc::sigaction(signo, &action, std::ptr::null_mut());
    }
}

extern "C" fn on_signal(signo: libc::c_int) {
    // SAFETY: only async-signal-safe calls (getpid, signal, raise, write) and errno access.
    unsafe {
        // A forked child that has not exec'd yet still runs this handler; it must die as it
        // would have without one, not wake RuForge's watcher.
        if libc::getpid() != OWNER_PID.load(Ordering::Relaxed) {
            libc::signal(signo, libc::SIG_DFL);
            libc::raise(signo);
            return;
        }
        let errno = *libc::__errno_location();
        let byte = signo as u8;
        libc::write(
            WAKE_FD.load(Ordering::Relaxed),
            (&byte as *const u8).cast(),
            1,
        );
        *libc::__errno_location() = errno;
    }
}

fn watch(read_fd: libc::c_int) {
    loop {
        let mut poll = libc::pollfd {
            fd: read_fd,
            events: libc::POLLIN,
            revents: 0,
        };
        // SAFETY: one valid pollfd.
        let ready = unsafe { libc::poll(&mut poll, 1, REAP_EVERY_MS) };
        if ready == 0 {
            crate::process_tree::reap_detached_zombies();
        } else if ready > 0 {
            let mut byte = 0u8;
            // SAFETY: reads one byte into a local.
            if unsafe { libc::read(read_fd, (&mut byte as *mut u8).cast(), 1) } == 1 {
                terminate(libc::c_int::from(byte));
            }
        } else if std::io::Error::last_os_error().kind() != std::io::ErrorKind::Interrupted {
            return;
        }
    }
}

fn terminate(signo: libc::c_int) -> ! {
    log::info!("signal {signo}: stopping child processes before exit");
    crate::child_job::kill_all_children();
    // SAFETY: restoring the default action and re-raising on this thread ends the process.
    unsafe {
        libc::signal(signo, libc::SIG_DFL);
        libc::raise(signo);
    }
    std::process::exit(exit_code(signo))
}

/// Shell convention for "killed by signal N", used only if re-raising did not end the process.
fn exit_code(signo: libc::c_int) -> i32 {
    128 + signo
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::BufRead;
    use std::os::unix::process::{CommandExt, ExitStatusExt};
    use std::process::{Command, Stdio};
    use std::time::Duration;

    const OWNER_ENV: &str = "RF_LINUX_SIGNALS_OWNER";

    #[test]
    fn exit_codes_follow_the_shell_convention() {
        assert_eq!(exit_code(libc::SIGHUP), 129);
        assert_eq!(exit_code(libc::SIGINT), 130);
        assert_eq!(exit_code(libc::SIGTERM), 143);
    }

    use crate::process_tree::{gone_within, running as alive};

    #[test]
    fn sigterm_sweeps_children_and_orphans_then_dies_by_the_signal() {
        let test_path = concat!(module_path!(), "::owner_process");
        let mut owner = crate::process_tree::ignored_test_process(test_path, OWNER_ENV)
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .unwrap();
        // libtest prints the test name on the same line before the owner's own output.
        let mut line = String::new();
        let mut reader = std::io::BufReader::new(owner.stdout.take().unwrap());
        while !line.contains("pids ") {
            line.clear();
            if reader.read_line(&mut line).unwrap() == 0 {
                break;
            }
        }
        let reported = line.split_once("pids ").map_or("", |(_, rest)| rest);
        let pids: Vec<u32> = reported
            .split_whitespace()
            .filter_map(|p| p.parse().ok())
            .collect();
        let [child, orphan, detached] = pids[..] else {
            let _ = owner.kill();
            let _ = owner.wait();
            panic!("owner reported {line:?}");
        };

        // SAFETY: plain signal send to our own child.
        unsafe { libc::kill(owner.id() as libc::pid_t, libc::SIGTERM) };
        let status = owner.wait().unwrap();
        let swept = (
            gone_within(child, Duration::from_secs(5)),
            gone_within(orphan, Duration::from_secs(5)),
        );
        let spared = alive(detached);
        // SAFETY: cleanup of the detached sleep this test started.
        unsafe { libc::kill(detached as libc::pid_t, libc::SIGKILL) };

        assert_eq!(status.signal(), Some(libc::SIGTERM));
        assert_eq!(swept, (true, true), "child or re-parented orphan survived");
        assert!(spared, "a launch in its own process group was swept");
    }

    #[test]
    #[ignore]
    fn owner_process() {
        if std::env::var_os(OWNER_ENV).is_none() {
            return;
        }
        install();
        let child = Command::new("sleep").arg("30").spawn().unwrap();
        let out = Command::new("sh")
            .args(["-c", "sleep 30 >/dev/null 2>&1 & echo $!"])
            .output()
            .unwrap();
        let orphan = String::from_utf8_lossy(&out.stdout).trim().to_string();
        let detached = Command::new("sleep")
            .arg("30")
            .process_group(0)
            .spawn()
            .unwrap();
        println!("pids {} {} {}", child.id(), orphan, detached.id());
        std::thread::sleep(Duration::from_secs(30));
    }
}
