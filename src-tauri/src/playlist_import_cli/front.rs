//! The terminal side of `ruforge --import`. It runs before Tauri starts and always exits on its own:
//! it checks the playlist, stages it, hands it to a separate RuForge process and returns an exit code.
//! Keeping the app in its own process means a script or agent that runs this command gets control back
//! instead of waiting on a window that stays open for hours.

use std::io::IsTerminal;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

use super::args::{
    file_label, parse_cli, read_import_file, read_import_stdin, resolve_import_path, CliRequest, ImportInput,
    ReadError, STAGED_FLAG,
};
use super::report::{render, Outcome, SentTo};
use super::staging::{remove_staged, stage_text};
use super::validate::validate_import;

/// A second instance forwards to the open app and exits within a moment; one still running after this
/// long has become the app itself.
const HANDOFF_WAIT: Duration = Duration::from_secs(4);

/// `Some(exit code)` when argv was a terminal command; `None` for a normal app launch.
pub fn run_terminal_command() -> Option<i32> {
    let request = parse_cli(std::env::args_os().map(|a| a.to_string_lossy().into_owned()))?;
    let json = matches!(
        request,
        CliRequest::Import { json: true, .. }
            | CliRequest::RegisterPath { json: true }
            | CliRequest::UnregisterPath { json: true }
            | CliRequest::Usage { json: true, .. }
    );
    let outcome = match request {
        CliRequest::Help => Outcome::Help,
        CliRequest::Usage { message, .. } => Outcome::Usage(message),
        CliRequest::Import { input, check, .. } => import(input, check),
        CliRequest::RegisterPath { .. } => super::path_command::register(),
        CliRequest::UnregisterPath { .. } => super::path_command::unregister(),
    };
    let rendered = render(&outcome, json);
    write_output(&rendered.stdout, &rendered.stderr);
    Some(rendered.code)
}

#[cfg(windows)]
fn write_output(stdout: &str, stderr: &str) {
    super::windows_io::write_output(stdout, stderr);
}

#[cfg(not(windows))]
fn write_output(stdout: &str, stderr: &str) {
    use std::io::Write;
    let _ = std::io::stdout().write_all(stdout.as_bytes());
    let _ = std::io::stderr().write_all(stderr.as_bytes());
}

fn read_input(input: &ImportInput) -> Result<(String, String), ReadError> {
    match input {
        ImportInput::Stdin => {
            if std::io::stdin().is_terminal() {
                return Err(ReadError {
                    code: "stdin_empty",
                    message: "--import - reads a piped playlist, but nothing was piped in.".into(),
                });
            }
            read_import_stdin(std::io::stdin().lock()).map(|t| ("stdin".to_string(), t))
        }
        ImportInput::File(raw) => {
            let cwd = std::env::current_dir().unwrap_or_default();
            let path = resolve_import_path(raw, &cwd);
            read_import_file(&path).map(|t| (file_label(&path), t))
        }
    }
}

fn import(input: ImportInput, check: bool) -> Outcome {
    let (label, text) = match read_input(&input) {
        Ok(v) => v,
        Err(e) => return Outcome::ReadFailed(e),
    };
    let summary = match validate_import(&text) {
        Ok(s) => s,
        Err(error) => return Outcome::Invalid { label, error },
    };
    if check {
        return Outcome::Checked { label, summary };
    }
    let staged = match stage_text(&text) {
        Ok(p) => p,
        Err(message) => return Outcome::AppFailed { label, message },
    };
    match hand_to_app(&staged) {
        Ok(sent_to) => Outcome::Opened { label, summary, sent_to },
        Err(message) => {
            remove_staged(&staged);
            Outcome::AppFailed { label, message }
        }
    }
}

fn hand_to_app(staged: &Path) -> Result<SentTo, String> {
    let exe = std::env::current_exe().map_err(|e| {
        let name = if cfg!(windows) { "ruforge.exe" } else { "the ruforge program" };
        format!("couldn't find {name} ({e})")
    })?;
    #[cfg(windows)]
    super::windows_io::stop_std_handle_inheritance();
    let mut child = spawn_app(&exe, staged)?;
    let started = Instant::now();
    while started.elapsed() < HANDOFF_WAIT {
        match child.try_wait() {
            Ok(Some(status)) if status.success() => return Ok(SentTo::Running),
            Ok(Some(status)) => return Err(format!("it exited with {status}")),
            Ok(None) => std::thread::sleep(Duration::from_millis(50)),
            Err(e) => return Err(e.to_string()),
        }
    }
    Ok(SentTo::Started)
}

fn app_command(exe: &PathBuf, staged: &Path) -> Command {
    let mut cmd = Command::new(exe);
    cmd.arg(STAGED_FLAG).arg(staged).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    cmd
}

/// Agent sandboxes often run commands in a job that kills every child when the command ends; RuForge
/// asks to leave that job so the window survives, and starts inside it when the job forbids leaving.
#[cfg(windows)]
fn spawn_app(exe: &PathBuf, staged: &Path) -> Result<std::process::Child, String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
    const CREATE_BREAKAWAY_FROM_JOB: u32 = 0x0100_0000;
    app_command(exe, staged)
        .creation_flags(CREATE_NEW_PROCESS_GROUP | CREATE_BREAKAWAY_FROM_JOB)
        .spawn()
        .or_else(|_| app_command(exe, staged).creation_flags(CREATE_NEW_PROCESS_GROUP).spawn())
        .map_err(|e| format!("couldn't start ruforge.exe ({e})"))
}

/// Inside an AppImage `exe` sits in the FUSE mount, which unmounts when this front exits and takes
/// the app with it, so the app starts from the AppImage file instead.
#[cfg(not(windows))]
fn spawn_app(exe: &PathBuf, staged: &Path) -> Result<std::process::Child, String> {
    let appimage = std::env::var_os("APPIMAGE").map(PathBuf::from).filter(|p| p.is_file());
    app_command(appimage.as_ref().unwrap_or(exe), staged)
        .spawn()
        .map_err(|e| format!("couldn't start ruforge ({e})"))
}
