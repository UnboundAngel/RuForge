//! `--register-path` / `--unregister-path`, run by the installer. Touches only the per-user PATH in
//! `HKCU\Environment` and the `bin` folder next to the exe, so no admin rights are involved.

use super::report::Outcome;
#[cfg(windows)]
use super::user_path::{looks_like_dev_build, path_with_entry, path_without_entry, shim_body, SHIM_NAME};

#[cfg(windows)]
fn bin_dir() -> Result<(std::path::PathBuf, String), String> {
    if crate::commands::store_install::is_packaged() {
        return Err("This is the Microsoft Store install: `ruforge` already works through its app alias, so your PATH was left alone.".into());
    }
    let exe = std::env::current_exe().map_err(|e| format!("Couldn't find ruforge.exe ({e})."))?;
    let exe_dir = exe.parent().ok_or("ruforge.exe has no folder.")?.to_path_buf();
    if looks_like_dev_build(&exe_dir) {
        return Err("This is a dev build, so RuForge didn't touch your PATH.".into());
    }
    let exe_name = exe.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    Ok((exe_dir.join("bin"), exe_name))
}

#[cfg(windows)]
pub fn register() -> Outcome {
    use super::windows_io::{announce_environment_change, read_user_path, write_user_path};
    let (bin, exe_name) = match bin_dir() {
        Ok(v) => v,
        Err(e) => return Outcome::PathFailed(e),
    };
    let dir = bin.to_string_lossy().into_owned();
    if let Err(e) = std::fs::create_dir_all(&bin).and_then(|_| std::fs::write(bin.join(SHIM_NAME), shim_body(&exe_name))) {
        return Outcome::PathFailed(format!("Couldn't write {SHIM_NAME} in {dir} ({e})."));
    }
    let current = match read_user_path() {
        Ok(v) => v,
        Err(e) => return Outcome::PathFailed(e),
    };
    let (value, kind) = match &current {
        Some((v, k)) => (v.as_str(), Some(*k)),
        None => ("", None),
    };
    let Some(next) = path_with_entry(value, &dir) else {
        return Outcome::PathAdded { dir, changed: false };
    };
    if let Err(e) = write_user_path(&next, kind) {
        return Outcome::PathFailed(e);
    }
    announce_environment_change();
    Outcome::PathAdded { dir, changed: true }
}

#[cfg(windows)]
pub fn unregister() -> Outcome {
    use super::windows_io::{announce_environment_change, read_user_path, write_user_path};
    let (bin, _) = match bin_dir() {
        Ok(v) => v,
        Err(e) => return Outcome::PathFailed(e),
    };
    let dir = bin.to_string_lossy().into_owned();
    let _ = std::fs::remove_file(bin.join(SHIM_NAME));
    let _ = std::fs::remove_dir(&bin);
    let (value, kind) = match read_user_path() {
        Ok(Some(v)) => v,
        Ok(None) => return Outcome::PathRemoved { dir, changed: false },
        Err(e) => return Outcome::PathFailed(e),
    };
    let Some(next) = path_without_entry(&value, &dir) else {
        return Outcome::PathRemoved { dir, changed: false };
    };
    if let Err(e) = write_user_path(&next, Some(kind)) {
        return Outcome::PathFailed(e);
    }
    announce_environment_change();
    Outcome::PathRemoved { dir, changed: true }
}

/// The .deb installs the binary as /usr/bin/ruforge, already on PATH. An AppImage run is a file
/// the user placed, so there is no stable directory to register.
#[cfg(not(windows))]
const NO_PATH_COMMAND: &str = "PATH registration is a Windows installer step; on Linux the .deb already installs ruforge to /usr/bin, and an AppImage runs from where you saved it.";

#[cfg(not(windows))]
pub fn register() -> Outcome {
    Outcome::PathFailed(NO_PATH_COMMAND.into())
}

#[cfg(not(windows))]
pub fn unregister() -> Outcome {
    Outcome::PathFailed(NO_PATH_COMMAND.into())
}
