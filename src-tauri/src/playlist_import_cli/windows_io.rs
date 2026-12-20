//! Win32 pieces of the terminal command: writing to whoever launched the GUI-subsystem exe, keeping
//! that caller's pipes out of the app process, and the per-user PATH value.

use std::io::Write;

use windows::core::{w, PCWSTR};
use windows::Win32::Foundation::{
    SetHandleInformation, ERROR_FILE_NOT_FOUND, HANDLE, HANDLE_FLAGS, HANDLE_FLAG_INHERIT, LPARAM, WPARAM,
};
use windows::Win32::Storage::FileSystem::{GetFileType, FILE_TYPE_UNKNOWN};
use windows::Win32::System::Console::{
    AttachConsole, FreeConsole, GetStdHandle, SetStdHandle, ATTACH_PARENT_PROCESS, STD_ERROR_HANDLE,
    STD_HANDLE, STD_INPUT_HANDLE, STD_OUTPUT_HANDLE,
};
use windows::Win32::System::Registry::{
    RegCloseKey, RegOpenKeyExW, RegQueryValueExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER, KEY_READ, KEY_WRITE,
    REG_EXPAND_SZ, REG_SZ, REG_VALUE_TYPE,
};
use windows::Win32::UI::WindowsAndMessaging::{
    SendMessageTimeoutW, HWND_BROADCAST, SMTO_ABORTIFHUNG, WM_SETTINGCHANGE,
};

const STD_IDS: [STD_HANDLE; 3] = [STD_INPUT_HANDLE, STD_OUTPUT_HANDLE, STD_ERROR_HANDLE];

fn usable(h: HANDLE) -> bool {
    !h.is_invalid() && !h.0.is_null() && unsafe { GetFileType(h) } != FILE_TYPE_UNKNOWN
}

/// An agent or script that pipes this exe passes real handles; a person in a terminal passes none to a
/// GUI-subsystem exe, so the text goes to the parent's console instead.
pub fn write_output(stdout: &str, stderr: &str) {
    let out = unsafe { GetStdHandle(STD_OUTPUT_HANDLE) }.unwrap_or_default();
    if usable(out) {
        let _ = std::io::stdout().write_all(stdout.as_bytes());
        let _ = std::io::stdout().flush();
        let _ = std::io::stderr().write_all(stderr.as_bytes());
        let _ = std::io::stderr().flush();
        return;
    }
    // AttachConsole fills empty std handles with console handles that FreeConsole closes; left in
    // place, a later write or an inherited handle could land on whatever reuses those values.
    let saved = STD_IDS.map(|id| unsafe { GetStdHandle(id) }.unwrap_or_default());
    if unsafe { AttachConsole(ATTACH_PARENT_PROCESS) }.is_err() {
        return;
    }
    if let Ok(mut con) = std::fs::OpenOptions::new().write(true).open("CONOUT$") {
        // From PowerShell the prompt may already be back, so start on a fresh line.
        let _ = write!(con, "\n{stdout}{stderr}");
    }
    let _ = unsafe { FreeConsole() };
    for (id, handle) in STD_IDS.into_iter().zip(saved) {
        let _ = unsafe { SetStdHandle(id, handle) };
    }
}

/// The app process outlives this command. If it inherited an agent's stdout pipe, the agent would
/// wait on that pipe until RuForge quits.
pub fn stop_std_handle_inheritance() {
    for id in STD_IDS {
        if let Ok(h) = unsafe { GetStdHandle(id) } {
            if usable(h) {
                let _ = unsafe { SetHandleInformation(h, HANDLE_FLAG_INHERIT.0, HANDLE_FLAGS(0)) };
            }
        }
    }
}

struct EnvKey(HKEY);

impl Drop for EnvKey {
    fn drop(&mut self) {
        let _ = unsafe { RegCloseKey(self.0) };
    }
}

fn open_env_key(write: bool) -> Result<EnvKey, String> {
    let mut key = HKEY::default();
    let access = if write { KEY_READ | KEY_WRITE } else { KEY_READ };
    let rc = unsafe { RegOpenKeyExW(HKEY_CURRENT_USER, w!("Environment"), None, access, &mut key) };
    rc.ok().map_err(|e| format!("Couldn't open your user environment settings: {e}"))?;
    Ok(EnvKey(key))
}

/// The raw user PATH and its registry type. Read without expanding, so `%USERPROFILE%\...` entries
/// are written back exactly as they were.
pub fn read_user_path() -> Result<Option<(String, REG_VALUE_TYPE)>, String> {
    let key = open_env_key(false)?;
    let mut kind = REG_VALUE_TYPE::default();
    let mut len = 0u32;
    let rc = unsafe { RegQueryValueExW(key.0, w!("Path"), None, Some(&mut kind), None, Some(&mut len)) };
    if rc == ERROR_FILE_NOT_FOUND {
        return Ok(None);
    }
    rc.ok().map_err(|e| format!("Couldn't read your user PATH: {e}"))?;
    if kind != REG_SZ && kind != REG_EXPAND_SZ {
        return Err("Your user PATH isn't stored as text, so RuForge left it alone.".into());
    }
    let mut buf = vec![0u16; (len as usize).div_ceil(2) + 1];
    let mut bytes = (buf.len() * 2) as u32;
    let rc = unsafe {
        RegQueryValueExW(key.0, w!("Path"), None, Some(&mut kind), Some(buf.as_mut_ptr().cast()), Some(&mut bytes))
    };
    rc.ok().map_err(|e| format!("Couldn't read your user PATH: {e}"))?;
    let units = &buf[..(bytes as usize / 2).min(buf.len())];
    let end = units.iter().position(|&u| u == 0).unwrap_or(units.len());
    let value = String::from_utf16(&units[..end]).map_err(|_| "Your user PATH has text RuForge can't read, so it left it alone.".to_string())?;
    Ok(Some((value, kind)))
}

pub fn write_user_path(value: &str, kind: Option<REG_VALUE_TYPE>) -> Result<(), String> {
    let key = open_env_key(true)?;
    let wide: Vec<u16> = value.encode_utf16().chain(std::iter::once(0)).collect();
    let bytes = unsafe { std::slice::from_raw_parts(wide.as_ptr().cast::<u8>(), wide.len() * 2) };
    let rc = unsafe { RegSetValueExW(key.0, w!("Path"), None, kind.unwrap_or(REG_EXPAND_SZ), Some(bytes)) };
    rc.ok().map_err(|e| format!("Couldn't save your user PATH: {e}"))
}

/// Explorer and new terminals only pick up the change after this broadcast.
pub fn announce_environment_change() {
    let _ = unsafe {
        SendMessageTimeoutW(
            HWND_BROADCAST,
            WM_SETTINGCHANGE,
            WPARAM(0),
            LPARAM(PCWSTR(w!("Environment").as_ptr()).0 as isize),
            SMTO_ABORTIFHUNG,
            5000,
            None,
        )
    };
}
