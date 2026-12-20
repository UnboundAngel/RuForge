//! Puts a `ruforge` command on the current user's PATH. The installer runs `ruforge.exe --register-path`
//! after install and `--unregister-path` before uninstall. Only the per-user `HKCU\Environment` value
//! changes, so nothing here needs admin. The text edits are std only so the test harness covers them.

/// The install folder also holds `uninstall.exe`, so PATH gets a `bin` folder with only this shim in it.
/// A batch file waits for the exe it runs, which suits the terminal side: it checks the playlist, hands
/// it to the app and exits with its code.
pub const SHIM_NAME: &str = "ruforge.cmd";

pub fn shim_body(exe_file_name: &str) -> String {
    format!("@echo off\r\n\"%~dp0..\\{exe_file_name}\" %*\r\nexit /b %ERRORLEVEL%\r\n")
}

fn same_dir(entry: &str, dir: &str) -> bool {
    let clean = |s: &str| s.trim().trim_matches('"').trim_end_matches(['\\', '/']).to_lowercase();
    !entry.trim().is_empty() && clean(entry) == clean(dir)
}

/// The PATH value with `dir` appended, or `None` when it is already there. Other entries, their order,
/// `%VARS%` and empty slots are kept byte for byte.
pub fn path_with_entry(current: &str, dir: &str) -> Option<String> {
    if current.split(';').any(|e| same_dir(e, dir)) {
        return None;
    }
    if current.trim().is_empty() {
        return Some(dir.to_string());
    }
    let sep = if current.ends_with(';') { "" } else { ";" };
    Some(format!("{current}{sep}{dir}"))
}

/// The PATH value without `dir`, or `None` when it wasn't there.
pub fn path_without_entry(current: &str, dir: &str) -> Option<String> {
    let parts: Vec<&str> = current.split(';').collect();
    let kept: Vec<&str> = parts.iter().copied().filter(|e| !same_dir(e, dir)).collect();
    (kept.len() != parts.len()).then(|| kept.join(";"))
}

/// A dev build lives under `target/debug` or `target/release`; putting that on PATH would outlive the
/// checkout, so only an installed copy registers.
pub fn looks_like_dev_build(exe_dir: &std::path::Path) -> bool {
    let parts: Vec<String> = exe_dir.components().map(|c| c.as_os_str().to_string_lossy().to_lowercase()).collect();
    parts.windows(2).any(|w| w[0] == "target" && (w[1] == "debug" || w[1] == "release"))
}
