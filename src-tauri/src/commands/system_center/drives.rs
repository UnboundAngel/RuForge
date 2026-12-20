//! Every local drive with its size and free space, for the Storage tab's whole-PC view.
//! Only letters, labels and byte counts leave this side; no folder is walked.

use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Drive {
    /// "C", without the colon, so the UI can match it against a folder's first letter.
    letter: String,
    label: Option<String>,
    total_bytes: u64,
    free_bytes: u64,
    removable: bool,
    system: bool,
    /// Holds RuForge's own app data, so the UI can mark its share on this drive.
    app_data: bool,
}

#[cfg_attr(target_os = "linux", allow(dead_code))]
fn drive_letter(path: &std::path::Path) -> Option<char> {
    let s = path.to_string_lossy();
    let mut chars = s.chars();
    let letter = chars.next()?;
    (chars.next() == Some(':')).then(|| letter.to_ascii_uppercase())
}

#[cfg(windows)]
pub fn list(app_data: &std::path::Path) -> Vec<Drive> {
    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::{GetDiskFreeSpaceExW, GetDriveTypeW, GetLogicalDrives, GetVolumeInformationW};

    // GetDriveTypeW codes; network, optical and RAM disks are left out on purpose.
    const REMOVABLE: u32 = 2;
    const FIXED: u32 = 3;

    let system = std::env::var("SystemDrive")
        .ok()
        .and_then(|s| s.chars().next())
        .map(|c| c.to_ascii_uppercase());
    let app_letter = drive_letter(app_data);
    let mask = unsafe { GetLogicalDrives() };
    let mut out = Vec::new();
    for i in 0..26u32 {
        if mask & (1 << i) == 0 {
            continue;
        }
        let letter = (b'A' + i as u8) as char;
        let root: Vec<u16> = format!("{letter}:\\").encode_utf16().chain(std::iter::once(0)).collect();
        let root = PCWSTR(root.as_ptr());
        let kind = unsafe { GetDriveTypeW(root) };
        if kind != FIXED && kind != REMOVABLE {
            continue;
        }
        let (mut free, mut total) = (0u64, 0u64);
        // An empty card reader answers with an error; skip it instead of showing a 0 B drive.
        if unsafe { GetDiskFreeSpaceExW(root, Some(&mut free), Some(&mut total), None) }.is_err() || total == 0 {
            continue;
        }
        let mut name = [0u16; 261];
        let label = unsafe { GetVolumeInformationW(root, Some(&mut name), None, None, None, None) }
            .ok()
            .map(|_| String::from_utf16_lossy(&name[..name.iter().position(|&c| c == 0).unwrap_or(0)]))
            .filter(|s| !s.trim().is_empty());
        out.push(Drive {
            letter: letter.to_string(),
            label,
            total_bytes: total,
            free_bytes: free,
            removable: kind == REMOVABLE,
            system: system == Some(letter),
            app_data: app_letter == Some(letter),
        });
    }
    out
}

#[cfg(target_os = "linux")]
mod linux;

/// Letters do not exist here, so `letter` carries the mount point.
#[cfg(target_os = "linux")]
pub fn list(app_data: &std::path::Path) -> Vec<Drive> {
    linux::list(app_data)
}

#[cfg(not(any(windows, target_os = "linux")))]
pub fn list(app_data: &std::path::Path) -> Vec<Drive> {
    let _ = drive_letter(app_data);
    Vec::new()
}
