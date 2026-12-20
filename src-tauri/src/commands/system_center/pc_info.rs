use serde::Serialize;

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PcInfo {
    pub os: String,
    pub os_build: Option<String>,
    pub arch: String,
    pub cpu: Option<String>,
    pub cpu_threads: usize,
    pub ram_bytes: Option<u64>,
    pub gpus: Vec<String>,
    pub directx: Option<String>,
}

pub fn read() -> PcInfo {
    let mut info = PcInfo {
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        cpu_threads: std::thread::available_parallelism().map(|n| n.get()).unwrap_or(0),
        ..PcInfo::default()
    };
    #[cfg(windows)]
    win::fill(&mut info);
    #[cfg(target_os = "linux")]
    linux::fill(&mut info);
    info
}

#[cfg(target_os = "linux")]
mod linux;

/// Registry ProductName still says "Windows 10" on Windows 11; the build number is the truth.
#[cfg_attr(not(windows), allow(dead_code))]
fn windows_name(product: &str, build: u32) -> String {
    if build >= 22000 && product.contains("Windows 10") {
        product.replacen("Windows 10", "Windows 11", 1)
    } else {
        product.to_string()
    }
}

#[cfg(windows)]
mod win {
    use super::{windows_name, PcInfo};
    use windows::core::{HSTRING, PCWSTR};
    use windows::Win32::Foundation::ERROR_SUCCESS;
    use windows::Win32::Graphics::Gdi::{EnumDisplayDevicesW, DISPLAY_DEVICEW, DISPLAY_DEVICE_MIRRORING_DRIVER};
    use windows::Win32::System::Registry::{RegGetValueW, HKEY_LOCAL_MACHINE, RRF_RT_REG_DWORD, RRF_RT_REG_SZ};
    use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};

    const NT_KEY: &str = "SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion";
    const CPU_KEY: &str = "HARDWARE\\DESCRIPTION\\System\\CentralProcessor\\0";
    /// Display adapters looked at; real machines have a handful, this only bounds a broken driver.
    const MAX_ADAPTERS: u32 = 32;

    fn reg_string(sub: &str, name: &str) -> Option<String> {
        let mut buf = [0u16; 512];
        let mut size = (buf.len() * 2) as u32;
        let status = unsafe {
            RegGetValueW(
                HKEY_LOCAL_MACHINE,
                &HSTRING::from(sub),
                &HSTRING::from(name),
                RRF_RT_REG_SZ,
                None,
                Some(buf.as_mut_ptr() as *mut std::ffi::c_void),
                Some(&mut size),
            )
        };
        if status != ERROR_SUCCESS {
            return None;
        }
        let len = (size as usize / 2).min(buf.len());
        let text = String::from_utf16_lossy(&buf[..len]);
        let text = text.trim_end_matches('\0').trim().to_string();
        (!text.is_empty()).then_some(text)
    }

    fn reg_dword(sub: &str, name: &str) -> Option<u32> {
        let mut value: u32 = 0;
        let mut size = 4u32;
        let status = unsafe {
            RegGetValueW(
                HKEY_LOCAL_MACHINE,
                &HSTRING::from(sub),
                &HSTRING::from(name),
                RRF_RT_REG_DWORD,
                None,
                Some(&mut value as *mut u32 as *mut std::ffi::c_void),
                Some(&mut size),
            )
        };
        (status == ERROR_SUCCESS).then_some(value)
    }

    fn wide(buf: &[u16]) -> String {
        let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
        String::from_utf16_lossy(&buf[..end]).trim().to_string()
    }

    fn gpus() -> Vec<String> {
        let mut out: Vec<String> = Vec::new();
        for index in 0..MAX_ADAPTERS {
            let mut dd = DISPLAY_DEVICEW { cb: std::mem::size_of::<DISPLAY_DEVICEW>() as u32, ..Default::default() };
            if !unsafe { EnumDisplayDevicesW(PCWSTR::null(), index, &mut dd, 0) }.as_bool() {
                break;
            }
            if dd.StateFlags.0 & DISPLAY_DEVICE_MIRRORING_DRIVER.0 != 0 {
                continue;
            }
            let name = wide(&dd.DeviceString);
            if !name.is_empty() && !out.contains(&name) {
                out.push(name);
            }
        }
        out
    }

    pub fn fill(info: &mut PcInfo) {
        let build_str = reg_string(NT_KEY, "CurrentBuild");
        let build: u32 = build_str.as_deref().and_then(|b| b.parse().ok()).unwrap_or(0);
        if let Some(product) = reg_string(NT_KEY, "ProductName") {
            let name = windows_name(&product, build);
            info.os = match reg_string(NT_KEY, "DisplayVersion") {
                Some(release) => format!("{name} {release}"),
                None => name,
            };
        }
        info.os_build = build_str.map(|b| match reg_dword(NT_KEY, "UBR") {
            Some(ubr) => format!("{b}.{ubr}"),
            None => b,
        });
        info.cpu = reg_string(CPU_KEY, "ProcessorNameString");
        let mut mem = MEMORYSTATUSEX { dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32, ..Default::default() };
        if unsafe { GlobalMemoryStatusEx(&mut mem) }.is_ok() {
            info.ram_bytes = Some(mem.ullTotalPhys);
        }
        info.gpus = gpus();
        // Every build RuForge supports (Windows 10 and later) ships DirectX 12.
        info.directx = (build >= 10240).then(|| "DirectX 12".to_string());
    }
}

#[cfg(test)]
mod tests {
    use super::windows_name;

    #[test]
    fn renames_windows_10_on_eleven_builds() {
        assert_eq!(windows_name("Windows 10 Pro", 26100), "Windows 11 Pro");
        assert_eq!(windows_name("Windows 10 Home", 19045), "Windows 10 Home");
        assert_eq!(windows_name("Windows 11 Pro", 26100), "Windows 11 Pro");
    }
}
