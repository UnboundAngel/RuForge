//! Debug builds mirror every app webview's console into `<app log dir>/console.log`. Agents read the
//! maintainer's dev window there with `scripts/dev/dev-logs.mjs`, since its CDP port stays closed
//! (`agent_profile::close_cdp_unless_agent`). Release builds write nothing.

use serde::Deserialize;
use tauri::Webview;

// Only the debug writer reads the fields; release builds take the payload and drop it.
#[derive(Deserialize)]
#[cfg_attr(not(debug_assertions), allow(dead_code))]
pub struct ConsoleLine {
    level: String,
    text: String,
}

#[tauri::command]
pub async fn dev_console_write(webview: Webview, lines: Vec<ConsoleLine>) -> Result<(), String> {
    #[cfg(debug_assertions)]
    {
        imp::write(&webview, lines)
    }
    #[cfg(not(debug_assertions))]
    {
        let _ = (webview, lines);
        Ok(())
    }
}

#[cfg(debug_assertions)]
mod imp {
    use super::ConsoleLine;
    use std::fs::{self, OpenOptions};
    use std::io::Write;
    use std::sync::Mutex;
    use tauri::{Manager, Webview};

    const MAX_LINES: usize = 200;
    const MAX_CHARS: usize = 8_000;
    // One old file is kept, so a chatty session cannot grow the folder past about twice this.
    const ROTATE_BYTES: u64 = 2 * 1024 * 1024;

    // Several windows flush at once; one writer keeps their entries whole.
    static WRITER: Mutex<()> = Mutex::new(());

    fn level_tag(level: &str) -> &'static str {
        match level {
            "error" => "ERROR",
            "warn" => "WARN",
            "debug" => "DEBUG",
            _ => "INFO",
        }
    }

    /// Continuation lines are indented so the reader can tell where one entry ends.
    fn entry(stamp: &str, label: &str, line: &ConsoleLine) -> String {
        let text: String = line.text.chars().take(MAX_CHARS).filter(|c| *c != '\r').collect();
        format!("{stamp}[{label}][{}] {}\n", level_tag(&line.level), text.replace('\n', "\n  "))
    }

    pub fn write(webview: &Webview, lines: Vec<ConsoleLine>) -> Result<(), String> {
        let label = webview.label();
        if !crate::webview_trust::is_app_webview(label) {
            return Err(format!("console mirror refused webview label: {label}"));
        }
        let dir = webview.app_handle().path().app_log_dir().map_err(|e| e.to_string())?;
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let path = dir.join("console.log");
        let stamp = chrono::Utc::now().format("[%Y-%m-%d][%H:%M:%S]").to_string();
        let body: String = lines.iter().take(MAX_LINES).map(|l| entry(&stamp, label, l)).collect();

        let _guard = WRITER.lock().map_err(|e| e.to_string())?;
        if fs::metadata(&path).map(|m| m.len() > ROTATE_BYTES).unwrap_or(false) {
            let _ = fs::rename(&path, dir.join("console.old.log"));
        }
        let mut file = OpenOptions::new().create(true).append(true).open(&path).map_err(|e| e.to_string())?;
        file.write_all(body.as_bytes()).map_err(|e| e.to_string())
    }
}
