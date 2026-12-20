//! Each yt-dlp / ffmpeg / ffprobe child gets its own kill-on-close job object. Dropping the
//! guard kills the whole tree (PyInstaller's second interpreter, yt-dlp's ffmpeg), and if
//! RuForge dies by any means the OS closes the handle and does the same.
//!
//! On Linux the guard is the child's pid and dropping it kills the tree, so a timed-out run takes
//! yt-dlp's python, deno and ffmpeg along, not just yt-dlp. It cannot cover a crash; the
//! parent-death signal below does that for the direct child.

use std::process::{Command, Output, Stdio};

pub struct ChildJob {
    #[cfg(windows)]
    handle: windows::Win32::Foundation::HANDLE,
    #[cfg(target_os = "linux")]
    pid: u32,
}

// SAFETY: a job handle is a kernel object reference usable from any thread.
unsafe impl Send for ChildJob {}
unsafe impl Sync for ChildJob {}

impl ChildJob {
    #[cfg(windows)]
    pub fn adopt(pid: u32) -> Option<ChildJob> {
        use windows::core::PCWSTR;
        use windows::Win32::Foundation::CloseHandle;
        use windows::Win32::System::JobObjects::{
            AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation,
            SetInformationJobObject, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
            JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
        };
        use windows::Win32::System::Threading::{OpenProcess, PROCESS_SET_QUOTA, PROCESS_TERMINATE};

        // SAFETY: every handle opened here is either owned by the returned guard or closed
        // before returning.
        unsafe {
            let job = ChildJob {
                handle: CreateJobObjectW(None, PCWSTR::null()).ok()?,
            };
            let mut info = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
            info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            SetInformationJobObject(
                job.handle,
                JobObjectExtendedLimitInformation,
                &info as *const _ as *const std::ffi::c_void,
                std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
            )
            .ok()?;
            let process = OpenProcess(PROCESS_SET_QUOTA | PROCESS_TERMINATE, false, pid).ok()?;
            let assigned = AssignProcessToJobObject(job.handle, process);
            let _ = CloseHandle(process);
            assigned.ok()?;
            Some(job)
        }
    }

    /// The child must stay unreaped until `exited`: the guard signals its pid on drop.
    #[cfg(target_os = "linux")]
    pub fn adopt(pid: u32) -> Option<ChildJob> {
        Some(ChildJob { pid })
    }

    #[cfg(all(not(windows), not(target_os = "linux")))]
    pub fn adopt(_pid: u32) -> Option<ChildJob> {
        None
    }

    /// Call once the child has been waited on, whatever the result: from then on its pid may
    /// name another process, which the Linux guard would kill on drop.
    pub fn exited(job: Option<ChildJob>) {
        #[cfg(target_os = "linux")]
        std::mem::forget(job);
        #[cfg(not(target_os = "linux"))]
        drop(job);
    }
}

#[cfg(target_os = "linux")]
impl Drop for ChildJob {
    fn drop(&mut self) {
        crate::process_tree::kill_tree(self.pid);
    }
}

#[cfg(windows)]
impl Drop for ChildJob {
    fn drop(&mut self) {
        // SAFETY: the handle is owned by this guard and closed exactly once.
        unsafe {
            let _ = windows::Win32::Foundation::CloseHandle(self.handle);
        }
    }
}

/// Linux stand-in for the job object: the kernel SIGKILLs the child when RuForge dies by any
/// means (crash, kill -9), which a graceful-exit sweep cannot cover. The signal follows the
/// *thread* that forked, so only call this on spawns made from async tasks or the main thread;
/// a `spawn_blocking` thread retires after idle and would take its child with it.
pub trait DieWithParent {
    fn die_with_parent(&mut self) -> &mut Self;
}

#[cfg(target_os = "linux")]
fn arm_parent_death_signal(parent: libc::pid_t) -> std::io::Result<()> {
    // SAFETY: prctl and getppid are async-signal-safe, which is all that may run between
    // fork and exec.
    unsafe {
        if libc::prctl(libc::PR_SET_PDEATHSIG, libc::SIGKILL as libc::c_ulong, 0, 0, 0) == -1 {
            return Err(std::io::Error::last_os_error());
        }
        // The parent may already be gone: the signal only fires for deaths after the prctl.
        if libc::getppid() != parent {
            return Err(std::io::Error::from_raw_os_error(libc::ESRCH));
        }
    }
    Ok(())
}

impl DieWithParent for Command {
    fn die_with_parent(&mut self) -> &mut Self {
        #[cfg(target_os = "linux")]
        {
            use std::os::unix::process::CommandExt;
            let parent = std::process::id() as libc::pid_t;
            // SAFETY: the closure only calls async-signal-safe functions.
            unsafe { self.pre_exec(move || arm_parent_death_signal(parent)) };
        }
        self
    }
}

impl DieWithParent for tokio::process::Command {
    fn die_with_parent(&mut self) -> &mut Self {
        #[cfg(target_os = "linux")]
        {
            let parent = std::process::id() as libc::pid_t;
            // SAFETY: the closure only calls async-signal-safe functions.
            unsafe { self.pre_exec(move || arm_parent_death_signal(parent)) };
        }
        self
    }
}

/// Exit and termination-signal sweep for children no helper above could arm, like shell-plugin
/// spawns. At exit everything RuForge started is expendable.
#[cfg(unix)]
pub fn kill_all_children() {
    #[cfg(target_os = "linux")]
    {
        crate::process_group::kill_owned_groups();
        crate::process_tree::kill_own_descendants();
    }
    #[cfg(not(target_os = "linux"))]
    crate::process_tree::kill_descendants(std::process::id());
}

/// Like `tauri_plugin_shell::process::Command::output`, but the child tree dies if this future
/// is dropped (a timeout abandoning it) or RuForge exits.
pub async fn output(cmd: impl Into<Command>) -> std::io::Result<Output> {
    run_output(tokio::process::Command::from(cmd.into())).await
}

/// `output` at idle CPU priority, for background work the user is not waiting on.
pub async fn output_idle(cmd: impl Into<Command>) -> std::io::Result<Output> {
    let mut cmd = tokio::process::Command::from(cmd.into());
    #[cfg(windows)]
    {
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        const IDLE_PRIORITY_CLASS: u32 = 0x0000_0040;
        cmd.creation_flags(CREATE_NO_WINDOW | IDLE_PRIORITY_CLASS);
    }
    run_output(cmd).await
}

async fn run_output(mut cmd: tokio::process::Command) -> std::io::Result<Output> {
    use crate::no_console::HostEnv;
    cmd.host_env()
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        // On Linux the guard kills the tree; tokio killing the root first would re-parent the
        // grandchildren out of the guard's reach.
        .kill_on_drop(cfg!(not(target_os = "linux")))
        .die_with_parent();
    let child = cmd.spawn()?;
    let job = child.id().and_then(ChildJob::adopt);
    let output = child.wait_with_output().await;
    ChildJob::exited(job);
    output
}

/// `output` on its own task: a caller that goes away (an HTTP client hanging up) no longer
/// stops the child. Only RuForge exiting does.
pub async fn output_detached(cmd: impl Into<Command>) -> std::io::Result<Output> {
    tokio::spawn(output(cmd.into()))
        .await
        .map_err(std::io::Error::other)?
}

#[cfg(all(test, target_os = "linux"))]
mod linux_tests {
    use super::*;
    use crate::process_tree::gone_within;

    #[test]
    fn armed_child_still_runs_to_completion() {
        let out = Command::new("echo").arg("ok").die_with_parent().output().unwrap();
        assert_eq!(out.stdout, b"ok\n");
    }

    #[test]
    fn dropping_the_guard_kills_child_and_grandchild() {
        use std::io::BufRead;
        use std::os::unix::process::ExitStatusExt;
        let mut sh = Command::new("sh")
            .args(["-c", "sleep 30 & echo $!; wait"])
            .stdout(Stdio::piped())
            .spawn()
            .unwrap();
        let mut line = String::new();
        std::io::BufReader::new(sh.stdout.take().unwrap()).read_line(&mut line).unwrap();
        let grandchild: u32 = line.trim().parse().unwrap();

        drop(ChildJob::adopt(sh.id()));

        assert_eq!(sh.wait().unwrap().signal(), Some(libc::SIGKILL));
        assert!(gone_within(grandchild, std::time::Duration::from_secs(5)), "grandchild {grandchild} survived");
    }

    #[test]
    fn timed_out_output_kills_the_tree() {
        use std::time::Duration;
        let marker = std::env::temp_dir().join(format!("rf_child_job_tree_{}", std::process::id()));
        let _ = std::fs::remove_file(&marker);
        let mut cmd = Command::new("sh");
        cmd.arg("-c").arg(format!("sleep 30 & echo $! > '{}'; wait", marker.display()));
        let rt = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
        let timed_out = rt.block_on(async {
            let run = tokio::time::timeout(Duration::from_secs(1), output(cmd)).await;
            run.is_err()
        });
        let grandchild: u32 = std::fs::read_to_string(&marker).unwrap().trim().parse().unwrap();
        let _ = std::fs::remove_file(&marker);
        assert!(timed_out, "sh should have hit the timeout");
        assert!(gone_within(grandchild, Duration::from_secs(5)), "grandchild {grandchild} survived");
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;
    use std::sync::Mutex;
    use std::time::Duration;

    static SERIAL: Mutex<()> = Mutex::new(());
    const OWNER_ENV: &str = "RF_CHILD_JOB_OWNER";

    fn child_pids(parent: u32) -> Vec<u32> {
        use windows::Win32::Foundation::CloseHandle;
        use windows::Win32::System::Diagnostics::ToolHelp::{
            CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
            TH32CS_SNAPPROCESS,
        };
        let mut out = Vec::new();
        unsafe {
            let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
                return out;
            };
            let mut entry = PROCESSENTRY32W {
                dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
                ..Default::default()
            };
            let mut ok = Process32FirstW(snap, &mut entry).is_ok();
            while ok {
                if entry.th32ParentProcessID == parent {
                    out.push(entry.th32ProcessID);
                }
                ok = Process32NextW(snap, &mut entry).is_ok();
            }
            let _ = CloseHandle(snap);
        }
        out
    }

    fn exits_within(pid: u32, wait: Duration) -> bool {
        use windows::Win32::Foundation::{CloseHandle, WAIT_OBJECT_0};
        use windows::Win32::System::Threading::{OpenProcess, WaitForSingleObject, PROCESS_SYNCHRONIZE};
        unsafe {
            let Ok(h) = OpenProcess(PROCESS_SYNCHRONIZE, false, pid) else {
                return true;
            };
            let r = WaitForSingleObject(h, wait.as_millis() as u32);
            let _ = CloseHandle(h);
            r == WAIT_OBJECT_0
        }
    }

    fn wait_for_children(parent: u32) -> Vec<u32> {
        for _ in 0..50 {
            let kids = child_pids(parent);
            if !kids.is_empty() {
                return kids;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        panic!("no child processes appeared under {parent}");
    }

    fn pinger() -> Command {
        let mut cmd = Command::new("cmd");
        cmd.args(["/c", "ping -n 60 127.0.0.1 >nul"]);
        cmd
    }

    #[test]
    fn dropping_the_guard_kills_child_and_grandchild() {
        let _serial = SERIAL.lock().unwrap_or_else(|e| e.into_inner());
        let mut child = pinger().spawn().unwrap();
        let job = ChildJob::adopt(child.id()).expect("adopt");
        let grandchildren = wait_for_children(child.id());

        drop(job);

        assert!(exits_within(child.id(), Duration::from_secs(5)));
        for pid in grandchildren {
            assert!(exits_within(pid, Duration::from_secs(5)), "grandchild {pid} survived");
        }
        let _ = child.wait();
    }

    #[test]
    fn timed_out_output_kills_the_tree() {
        let _serial = SERIAL.lock().unwrap_or_else(|e| e.into_inner());
        let rt = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .unwrap();
        let me = std::process::id();
        let before = child_pids(me);
        let (result, tree) = rt.block_on(async {
            let probe = async {
                for _ in 0..25 {
                    tokio::time::sleep(Duration::from_millis(100)).await;
                    let kids: Vec<u32> =
                        child_pids(me).into_iter().filter(|p| !before.contains(p)).collect();
                    if let Some(&cmd) = kids.first() {
                        let grand = child_pids(cmd);
                        if !grand.is_empty() {
                            return [vec![cmd], grand].concat();
                        }
                    }
                }
                Vec::new()
            };
            tokio::join!(tokio::time::timeout(Duration::from_secs(3), output(pinger())), probe)
        });
        assert!(result.is_err(), "pinger should have hit the timeout");
        assert!(tree.len() >= 2, "expected cmd and ping, saw {tree:?}");
        for pid in tree {
            assert!(exits_within(pid, Duration::from_secs(5)), "{pid} survived the abandoned output");
        }
    }

    fn slow_writer(marker: &std::path::Path) -> Command {
        use std::os::windows::process::CommandExt;
        let mut cmd = Command::new("cmd");
        cmd.raw_arg(format!(
            "/c ping -n 4 127.0.0.1 >nul & echo done>\"{}\"& echo done",
            marker.display()
        ));
        cmd
    }

    fn marker(name: &str) -> std::path::PathBuf {
        let p = std::env::temp_dir().join(format!("rf_child_job_{name}_{}", std::process::id()));
        let _ = std::fs::remove_file(&p);
        p
    }

    #[test]
    fn a_long_run_finishes_with_its_job_held() {
        let _serial = SERIAL.lock().unwrap_or_else(|e| e.into_inner());
        let done = marker("long");
        let rt = tokio::runtime::Runtime::new().unwrap();
        let out = rt.block_on(output(slow_writer(&done))).unwrap();
        assert!(out.status.success());
        assert!(String::from_utf8_lossy(&out.stdout).contains("done"));
        assert!(done.is_file(), "child was cut short before it wrote its result");
        let _ = std::fs::remove_file(done);
    }

    #[test]
    fn a_detached_run_outlives_a_caller_that_hangs_up() {
        let _serial = SERIAL.lock().unwrap_or_else(|e| e.into_inner());
        let done = marker("detached");
        let rt = tokio::runtime::Runtime::new().unwrap();
        rt.block_on(async {
            let hung_up =
                tokio::time::timeout(Duration::from_millis(500), output_detached(slow_writer(&done))).await;
            assert!(hung_up.is_err(), "caller should have given up first");
            for _ in 0..80 {
                if done.is_file() {
                    break;
                }
                tokio::time::sleep(Duration::from_millis(100)).await;
            }
        });
        assert!(done.is_file(), "detached child died with its caller");
        let _ = std::fs::remove_file(done);
    }

    #[test]
    fn force_killed_owner_takes_its_children() {
        let _serial = SERIAL.lock().unwrap_or_else(|e| e.into_inner());
        let name = concat!(module_path!(), "::owner_process");
        let filter = name.split_once("::").map(|(_, rest)| rest).unwrap_or(name);
        let mut owner = Command::new(std::env::current_exe().unwrap())
            .args(["--ignored", "--exact", filter, "--nocapture", "--test-threads=1"])
            .env(OWNER_ENV, "1")
            .stdout(Stdio::piped())
            .spawn()
            .unwrap();

        let mut grandchild = None;
        for _ in 0..100 {
            if let Some(&cmd) = child_pids(owner.id()).first() {
                if let Some(&ping) = child_pids(cmd).first() {
                    grandchild = Some((cmd, ping));
                    break;
                }
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        let (cmd, ping) = grandchild.expect("owner never spawned its pinger");

        owner.kill().unwrap();
        let _ = owner.wait();

        assert!(exits_within(cmd, Duration::from_secs(5)), "child {cmd} outlived its owner");
        assert!(exits_within(ping, Duration::from_secs(5)), "grandchild {ping} outlived its owner");
    }

    #[test]
    #[ignore]
    fn owner_process() {
        if std::env::var_os(OWNER_ENV).is_none() {
            return;
        }
        let child = pinger().spawn().unwrap();
        let _job = ChildJob::adopt(child.id()).expect("adopt");
        std::thread::sleep(Duration::from_secs(60));
    }
}
