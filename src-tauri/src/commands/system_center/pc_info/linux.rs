//! PC facts from /proc, /etc and /sys. Anything unreadable stays empty and the UI hides the row.

use super::PcInfo;

/// Card entries looked at under /sys/class/drm; only bounds a broken tree.
const MAX_CARDS: usize = 16;

pub fn fill(info: &mut PcInfo) {
    if let Some(name) = std::fs::read_to_string("/etc/os-release").ok().and_then(|t| os_pretty_name(&t)) {
        info.os = name;
    }
    info.os_build = std::fs::read_to_string("/proc/sys/kernel/osrelease")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    info.cpu = std::fs::read_to_string("/proc/cpuinfo").ok().and_then(|t| cpu_model(&t));
    info.ram_bytes = std::fs::read_to_string("/proc/meminfo").ok().and_then(|t| mem_total_bytes(&t));
    info.gpus = gpus();
}

fn os_pretty_name(text: &str) -> Option<String> {
    let value = text.lines().find_map(|l| l.strip_prefix("PRETTY_NAME="))?;
    let value = value.trim().trim_matches(|c| c == '"' || c == '\'').trim();
    (!value.is_empty()).then(|| value.to_string())
}

fn cpu_model(text: &str) -> Option<String> {
    text.lines()
        .filter_map(|l| l.split_once(':').map(|(k, v)| (k.trim(), v.trim())))
        .find(|(k, v)| (*k == "model name" || *k == "Model" || *k == "Hardware") && !v.is_empty())
        .map(|(_, v)| v.to_string())
}

fn mem_total_bytes(text: &str) -> Option<u64> {
    let rest = text.lines().find_map(|l| l.strip_prefix("MemTotal:"))?;
    let kb: u64 = rest.split_whitespace().next()?.parse().ok()?;
    kb.checked_mul(1024)
}

fn vendor_name(id: &str) -> Option<&'static str> {
    match id.trim().to_ascii_lowercase().as_str() {
        "0x10de" => Some("NVIDIA"),
        "0x1002" | "0x1022" => Some("AMD"),
        "0x8086" => Some("Intel"),
        "0x1af4" | "0x1234" => Some("Virtual GPU"),
        "0x15ad" => Some("VMware"),
        "0x5143" => Some("Qualcomm"),
        _ => None,
    }
}

/// "NVIDIA GPU (nvidia)" style label; a device id alone says nothing to a user, the driver does.
fn gpu_label(vendor: &str, driver: Option<&str>) -> Option<String> {
    let name = vendor_name(vendor)?;
    Some(match driver {
        Some(d) if !d.is_empty() => format!("{name} GPU ({d})"),
        _ => format!("{name} GPU"),
    })
}

fn uevent_driver(text: &str) -> Option<String> {
    text.lines().find_map(|l| l.strip_prefix("DRIVER=")).map(|s| s.trim().to_string())
}

fn gpus() -> Vec<String> {
    let Ok(dir) = std::fs::read_dir("/sys/class/drm") else { return Vec::new() };
    let mut out: Vec<String> = Vec::new();
    for entry in dir.flatten().take(MAX_CARDS) {
        let name = entry.file_name().to_string_lossy().into_owned();
        // "card0" only; "card0-HDMI-A-1" are connectors and "renderD128" duplicates the card.
        if !name.starts_with("card") || name[4..].is_empty() || !name[4..].chars().all(|c| c.is_ascii_digit()) {
            continue;
        }
        let device = entry.path().join("device");
        let Ok(vendor) = std::fs::read_to_string(device.join("vendor")) else { continue };
        let driver = std::fs::read_to_string(device.join("uevent")).ok().and_then(|t| uevent_driver(&t));
        if let Some(label) = gpu_label(&vendor, driver.as_deref()) {
            if !out.contains(&label) {
                out.push(label);
            }
        }
    }
    out.sort();
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_os_release() {
        assert_eq!(os_pretty_name("NAME=\"Ubuntu\"\nPRETTY_NAME=\"Ubuntu 24.04.1 LTS\"\n").as_deref(), Some("Ubuntu 24.04.1 LTS"));
        assert_eq!(os_pretty_name("NAME=x\n"), None);
    }

    #[test]
    fn reads_cpu_and_memory() {
        assert_eq!(cpu_model("processor\t: 0\nmodel name\t: AMD Ryzen 7 5800X\n").as_deref(), Some("AMD Ryzen 7 5800X"));
        assert_eq!(cpu_model("processor : 0\n"), None);
        assert_eq!(mem_total_bytes("MemTotal:       16384 kB\nMemFree: 1 kB\n"), Some(16384 * 1024));
        assert_eq!(mem_total_bytes("MemFree: 1 kB\n"), None);
    }

    #[test]
    fn labels_gpus() {
        assert_eq!(gpu_label("0x10de\n", Some("nvidia")).as_deref(), Some("NVIDIA GPU (nvidia)"));
        assert_eq!(gpu_label("0x8086", None).as_deref(), Some("Intel GPU"));
        assert_eq!(gpu_label("0xffff", None), None);
        assert_eq!(uevent_driver("DRIVER=amdgpu\nPCI_ID=1002:73BF\n").as_deref(), Some("amdgpu"));
    }
}
