//! Linux only: the GStreamer libav plugin is a system package, so it is detected through the
//! GStreamer registry and installed through the distro's package manager behind one polkit prompt.
//! The command and package come from the table below, never from the frontend.

use std::path::Path;
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};
use tokio::process::Command;

use crate::no_console::HostEnv;

pub const EVENT: &str = "codec-pack-install";
const INSPECT_TIMEOUT: Duration = Duration::from_secs(5);
const PLUGIN_FILE: &str = "libgstlibav.so";
const PLUGIN_DIRS: [&str; 5] = [
    "/usr/lib/x86_64-linux-gnu/gstreamer-1.0",
    "/usr/lib64/gstreamer-1.0",
    "/usr/lib/gstreamer-1.0",
    "/usr/lib/aarch64-linux-gnu/gstreamer-1.0",
    "/usr/local/lib/gstreamer-1.0",
];

static RUNNING: AtomicBool = AtomicBool::new(false);

struct Recipe {
    /// os-release ID or ID_LIKE tokens that select this row.
    ids: &'static [&'static str],
    argv: &'static [&'static str],
    note: Option<&'static str>,
}

const RECIPES: [Recipe; 4] = [
    Recipe {
        ids: &["debian", "ubuntu"],
        argv: &["apt-get", "install", "-y", "gstreamer1.0-libav"],
        note: None,
    },
    Recipe {
        ids: &["fedora", "rhel", "centos"],
        argv: &["dnf", "install", "-y", "gstreamer1-libav"],
        note: Some("Needs the RPM Fusion repository enabled."),
    },
    Recipe {
        ids: &["arch"],
        argv: &["pacman", "-S", "--noconfirm", "gst-libav"],
        note: None,
    },
    Recipe {
        ids: &["opensuse", "suse", "sles"],
        argv: &["zypper", "--non-interactive", "install", "gstreamer-plugins-libav"],
        note: Some("Needs the Packman repository enabled."),
    },
];

fn os_release_value(text: &str, key: &str) -> Vec<String> {
    text.lines()
        .filter_map(|l| l.trim().strip_prefix(key)?.strip_prefix('='))
        .flat_map(|v| v.trim_matches(|c| c == '"' || c == '\'').split_whitespace().map(str::to_ascii_lowercase).collect::<Vec<_>>())
        .collect()
}

/// Recipe for the distro named by os-release text: its own ID wins over the ID_LIKE family.
fn recipe_for(os_release: &str) -> Option<&'static Recipe> {
    let mut ids = os_release_value(os_release, "ID");
    ids.extend(os_release_value(os_release, "ID_LIKE"));
    ids.iter().find_map(|id| RECIPES.iter().find(|r| r.ids.contains(&id.as_str())))
}

fn host_recipe() -> Option<&'static Recipe> {
    recipe_for(&std::fs::read_to_string("/etc/os-release").ok()?)
}

fn command_line(r: &Recipe) -> String {
    format!("sudo {}", r.argv.join(" "))
}

fn pkexec_path() -> Option<&'static str> {
    ["/usr/bin/pkexec", "/bin/pkexec"].into_iter().find(|p| Path::new(p).is_file())
}

/// `None` means gst-inspect could not run, so the caller falls back to the plugin file.
fn installed_from_exit(code: Option<Option<i32>>) -> Option<bool> {
    code.map(|c| c == Some(0))
}

/// Detect argv from the pinned manifest copy, never the fetched one, since it is executed.
fn detect_argv() -> Vec<String> {
    super::manifest::embedded()
        .and_then(|m| m.codec_detect)
        .filter(|a| a[0] == "gst-inspect-1.0")
        .unwrap_or_else(|| vec!["gst-inspect-1.0".into(), "avdec_h264".into()])
}

async fn inspect_exit() -> Option<Option<i32>> {
    let argv = detect_argv();
    let mut cmd = Command::new(&argv[0]);
    cmd.host_env().args(&argv[1..]).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).kill_on_drop(true);
    let status = tokio::time::timeout(INSPECT_TIMEOUT, cmd.status()).await;
    match status {
        Ok(Ok(s)) => Some(s.code()),
        // Timed out: the registry exists but is unusable, count it as not installed.
        Err(_) => Some(None),
        Ok(Err(_)) => None,
    }
}

fn plugin_file_present() -> bool {
    PLUGIN_DIRS.iter().any(|d| Path::new(d).join(PLUGIN_FILE).is_file())
}

async fn is_installed() -> bool {
    match installed_from_exit(inspect_exit().await) {
        Some(found) => found,
        None => plugin_file_present(),
    }
}

/// Tried in this order; the first one found on PATH runs the install. xdg-terminal-exec goes
/// first because it opens the terminal the user picked.
const TERMINALS: [&str; 12] = [
    "xdg-terminal-exec",
    "x-terminal-emulator",
    "ptyxis",
    "gnome-terminal",
    "kgx",
    "konsole",
    "xfce4-terminal",
    "kitty",
    "foot",
    "wezterm",
    "alacritty",
    "xterm",
];
const FIXED_BIN_DIRS: [&str; 3] = ["/usr/bin", "/bin", "/usr/local/bin"];

fn first_terminal(is_present: impl Fn(&str) -> bool) -> Option<&'static str> {
    TERMINALS.into_iter().find(|t| is_present(t))
}

fn on_path(name: &str) -> bool {
    let path_dirs = std::env::var_os("PATH").map(|p| std::env::split_paths(&p).collect::<Vec<_>>()).unwrap_or_default();
    FIXED_BIN_DIRS.iter().map(Path::new).map(Path::to_path_buf).chain(path_dirs).any(|d| d.join(name).is_file())
}

/// Each terminal spells "run this program" differently; the program is always `sh -c <script>`.
fn terminal_argv(terminal: &str, script: &str) -> Vec<String> {
    let flag: &[&str] = match terminal {
        "gnome-terminal" | "kgx" => &["--"],
        // Its own window, not a tab in a Ptyxis window that is already open somewhere.
        "ptyxis" => &["--new-window", "--"],
        "wezterm" => &["start", "--"],
        "xfce4-terminal" => &["-x"],
        "kitty" | "foot" | "xdg-terminal-exec" => &[],
        _ => &["-e"],
    };
    flag.iter().copied().chain(["sh", "-c", script]).map(String::from).collect()
}

/// Built only from the pinned recipe; the wait keeps the window open so sudo output stays readable.
fn terminal_script(recipe: &Recipe) -> String {
    format!("{}; echo; echo \"Close this window when it finishes.\"; read _", command_line(recipe))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CodecPackStatus {
    pub installed: bool,
    pub installing: bool,
    /// True when one polkit prompt can install it from inside the app.
    pub can_auto_install: bool,
    /// True when a terminal emulator exists to run the install by hand-off.
    pub terminal_available: bool,
    /// Exact command to run by hand, with any repository requirement appended.
    pub instructions: Option<String>,
}

/// Part of `get_tools_status`; `None` off Linux, where there is no codec pack.
pub async fn status() -> Option<CodecPackStatus> {
    if !cfg!(target_os = "linux") {
        return None;
    }
    let recipe = host_recipe();
    Some(CodecPackStatus {
        installed: is_installed().await,
        installing: RUNNING.load(Ordering::Relaxed),
        can_auto_install: recipe.is_some() && pkexec_path().is_some(),
        terminal_available: first_terminal(on_path).is_some(),
        instructions: recipe.map(|r| match r.note {
            Some(n) => format!("{} ({n})", command_line(r)),
            None => command_line(r),
        }),
    })
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Progress {
    phase: &'static str,
    line: Option<String>,
    error: Option<String>,
}

fn emit(app: &AppHandle, phase: &'static str, line: Option<String>, error: Option<String>) {
    let _ = app.emit(EVENT, Progress { phase, line, error });
}

struct RunGuard;

impl Drop for RunGuard {
    fn drop(&mut self) {
        RUNNING.store(false, Ordering::Relaxed);
    }
}

/// Starts the install in the background; progress arrives on `codec-pack-install`.
#[tauri::command]
pub async fn install_codec_pack(app: AppHandle) -> Result<(), String> {
    if !cfg!(target_os = "linux") {
        return Err("The codec pack is Linux only.".into());
    }
    let recipe = host_recipe().ok_or("Unknown Linux distribution; install the codec pack by hand.")?;
    let pkexec = pkexec_path().ok_or("pkexec is not available; install the codec pack by hand.")?;
    if RUNNING.swap(true, Ordering::AcqRel) {
        return Ok(());
    }
    tauri::async_runtime::spawn(async move {
        let _guard = RunGuard;
        emit(&app, "installing", None, None);
        match run(&app, pkexec, recipe).await {
            Ok(()) => emit(&app, "done", None, None),
            Err(e) => {
                crate::rf_log!("tools.install", log::Level::Warn, "codec pack install failed: {}", e);
                emit(&app, "error", None, Some(e));
            }
        }
    });
    Ok(())
}

/// Fallback when pkexec is missing or has no polkit agent: opens a terminal running the pinned `sudo` command.
/// Takes no arguments on purpose, so nothing from the frontend reaches the shell.
#[tauri::command]
pub fn install_codec_pack_in_terminal() -> Result<String, String> {
    if !cfg!(target_os = "linux") {
        return Err("no_recipe".into());
    }
    let recipe = host_recipe().ok_or("no_recipe")?;
    let terminal = first_terminal(on_path).ok_or("no_terminal")?;
    let mut cmd = std::process::Command::new(terminal);
    cmd.host_env()
        .args(terminal_argv(terminal, &terminal_script(recipe)))
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    // Its own process group keeps the exit sweep from killing a package install mid-way when
    // RuForge closes first, and lets the zombie reaper collect the terminal.
    #[cfg(unix)]
    std::os::unix::process::CommandExt::process_group(&mut cmd, 0);
    cmd.spawn().map_err(|e| {
        crate::rf_log!("tools.install", log::Level::Warn, "codec pack terminal spawn failed: {}", e);
        "spawn_failed".to_string()
    })?;
    Ok(terminal.to_string())
}

/// Error code the frontend answers by moving the install to a terminal: pkexec found no polkit
/// agent to ask for the password (common on i3, sway and Hyprland), so retrying it cannot work.
const NO_POLKIT_AGENT: &str = "no_polkit_agent";
const STDERR_CAP: u64 = 64 * 1024;

fn exit_error(code: Option<i32>, stderr: &str) -> String {
    if stderr.to_ascii_lowercase().contains("no authentication agent") {
        return NO_POLKIT_AGENT.into();
    }
    match code {
        Some(126) | Some(127) => "Install was cancelled or not authorized.".into(),
        Some(c) => format!("The package manager failed (exit {c})."),
        None => "The package manager was stopped.".into(),
    }
}

async fn forward_stdout(app: &AppHandle, out: Option<tokio::process::ChildStdout>) {
    let Some(out) = out else { return };
    let mut lines = BufReader::new(out).lines();
    while let Ok(Some(line)) = lines.next_line().await {
        emit(app, "installing", Some(line.chars().take(120).collect()), None);
    }
}

/// Read alongside stdout so a chatty package manager cannot stall on a full stderr pipe.
async fn read_stderr(err: Option<tokio::process::ChildStderr>) -> String {
    let mut buf = Vec::new();
    if let Some(mut err) = err {
        let _ = (&mut err).take(STDERR_CAP).read_to_end(&mut buf).await;
        let _ = tokio::io::copy(&mut err, &mut tokio::io::sink()).await;
    }
    String::from_utf8_lossy(&buf).into_owned()
}

async fn run(app: &AppHandle, pkexec: &str, recipe: &Recipe) -> Result<(), String> {
    let mut child = Command::new(pkexec)
        .host_env()
        .args(recipe.argv)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .spawn()
        .map_err(|e| format!("Could not start pkexec: {e}"))?;
    let ((), stderr) = tokio::join!(forward_stdout(app, child.stdout.take()), read_stderr(child.stderr.take()));
    let status = child.wait().await.map_err(|e| e.to_string())?;
    if status.success() {
        if is_installed().await { Ok(()) } else { Err("Installed, but the H.264 decoder is still missing. Restart RuForge and check again.".into()) }
    } else {
        Err(exit_error(status.code(), &stderr))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn argv0(os: &str) -> Option<&'static str> {
        recipe_for(os).map(|r| r.argv.last().copied())
            .flatten()
    }

    #[test]
    fn picks_recipe_by_id_and_id_like() {
        assert_eq!(argv0("NAME=\"Ubuntu\"\nID=ubuntu\nID_LIKE=debian\n"), Some("gstreamer1.0-libav"));
        assert_eq!(argv0("ID=linuxmint\nID_LIKE=\"ubuntu debian\"\n"), Some("gstreamer1.0-libav"));
        assert_eq!(argv0("ID=fedora\n"), Some("gstreamer1-libav"));
        assert_eq!(argv0("ID=manjaro\nID_LIKE=arch\n"), Some("gst-libav"));
        assert_eq!(argv0("ID=\"opensuse-tumbleweed\"\nID_LIKE=\"opensuse suse\"\n"), Some("gstreamer-plugins-libav"));
        assert_eq!(argv0("ID=\"Arch\"\n"), Some("gst-libav"));
    }

    #[test]
    fn unknown_distro_has_no_recipe() {
        assert!(recipe_for("ID=nixos\n").is_none());
        assert!(recipe_for("").is_none());
        assert!(recipe_for("VERSION_ID=\"22.04\"\n").is_none());
    }

    #[test]
    fn instructions_name_the_manager() {
        let r = recipe_for("ID=fedora\n").unwrap();
        assert_eq!(command_line(r), "sudo dnf install -y gstreamer1-libav");
        assert!(r.note.is_some());
    }

    #[test]
    fn exit_codes_decide_installed() {
        assert_eq!(installed_from_exit(Some(Some(0))), Some(true));
        assert_eq!(installed_from_exit(Some(Some(1))), Some(false));
        assert_eq!(installed_from_exit(Some(None)), Some(false));
        assert_eq!(installed_from_exit(None), None);
    }

    #[test]
    fn terminal_pick_follows_list_order() {
        assert_eq!(first_terminal(|_| true), Some("xdg-terminal-exec"));
        assert_eq!(first_terminal(|t| t != "xdg-terminal-exec"), Some("x-terminal-emulator"));
        assert_eq!(first_terminal(|t| t == "kitty" || t == "xterm"), Some("kitty"));
        assert_eq!(first_terminal(|t| t == "xterm"), Some("xterm"));
        assert_eq!(first_terminal(|_| false), None);
    }

    #[test]
    fn terminal_argv_per_emulator() {
        let want = |flag: &[&str]| -> Vec<String> { flag.iter().copied().chain(["sh", "-c", "S"]).map(String::from).collect() };
        assert_eq!(terminal_argv("x-terminal-emulator", "S"), want(&["-e"]));
        assert_eq!(terminal_argv("gnome-terminal", "S"), want(&["--"]));
        assert_eq!(terminal_argv("konsole", "S"), want(&["-e"]));
        assert_eq!(terminal_argv("xfce4-terminal", "S"), want(&["-x"]));
        assert_eq!(terminal_argv("kitty", "S"), want(&[]));
        assert_eq!(terminal_argv("alacritty", "S"), want(&["-e"]));
        assert_eq!(terminal_argv("xterm", "S"), want(&["-e"]));
        assert_eq!(terminal_argv("ptyxis", "S"), want(&["--new-window", "--"]));
        assert_eq!(terminal_argv("kgx", "S"), want(&["--"]));
        assert_eq!(terminal_argv("foot", "S"), want(&[]));
        assert_eq!(terminal_argv("wezterm", "S"), want(&["start", "--"]));
        assert_eq!(terminal_argv("xdg-terminal-exec", "S"), want(&[]));
    }

    #[test]
    fn terminal_script_runs_only_the_recipe() {
        let r = recipe_for("ID=arch\n").unwrap();
        let script = terminal_script(r);
        assert!(script.starts_with("sudo pacman -S --noconfirm gst-libav; "));
        assert!(script.ends_with("read _"));
        assert_eq!(script.matches("sudo").count(), 1);
    }

    #[test]
    fn pkexec_dismissal_reads_as_cancel() {
        assert!(exit_error(Some(126), "").contains("cancelled"));
        assert!(exit_error(Some(127), "Error executing command as another user: Not authorized").contains("cancelled"));
        assert!(exit_error(Some(100), "").contains("100"));
    }

    #[test]
    fn missing_polkit_agent_gets_its_own_code() {
        let stderr = "Error executing command as another user: No authentication agent found.\n";
        assert_eq!(exit_error(Some(127), stderr), NO_POLKIT_AGENT);
    }
}
