//! Launcher progress and count badge for Linux docks (GNOME Dash to Dock, KDE, Plasma, Unity).
//! Windows shows download progress through the taskbar; here the same download events drive the
//! Unity LauncherEntry `Update` signal. A desktop with no listener makes the emit a no-op.

use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};

use tauri::{AppHandle, Listener};
use zbus::blocking::Connection;
use zbus::zvariant::Value;

/// Matches the `.desktop` file Tauri's bundler writes from `mainBinaryName`.
const DESKTOP_URI: &str = "application://ruforge.desktop";
const ENTRY_PATH: &str = "/com/canonical/unity/launcherentry/ruforge";
const ENTRY_IFACE: &str = "com.canonical.Unity.LauncherEntry";

#[derive(Default)]
struct Tracker {
    /// Active download job id to its percentage (0..100).
    jobs: HashMap<String, f64>,
    conn: Option<Connection>,
}

static TRACKER: OnceLock<Mutex<Tracker>> = OnceLock::new();

fn tracker() -> &'static Mutex<Tracker> {
    TRACKER.get_or_init(|| Mutex::new(Tracker::default()))
}

/// (progress 0..1, visible, count) for the launcher entry.
fn summarize(jobs: &HashMap<String, f64>) -> (f64, bool, i64) {
    if jobs.is_empty() {
        return (0.0, false, 0);
    }
    let mean = jobs.values().sum::<f64>() / jobs.len() as f64;
    ((mean / 100.0).clamp(0.0, 1.0), true, jobs.len() as i64)
}

fn session_bus_present() -> bool {
    std::env::var_os("DBUS_SESSION_BUS_ADDRESS").is_some_and(|v| !v.is_empty())
        || std::env::var_os("XDG_RUNTIME_DIR")
            .is_some_and(|dir| std::path::Path::new(&dir).join("bus").exists())
}

fn emit(t: &mut Tracker) {
    if t.conn.is_none() {
        if !session_bus_present() {
            return;
        }
        t.conn = Connection::session().ok();
    }
    let Some(conn) = &t.conn else { return };
    let (progress, visible, count) = summarize(&t.jobs);
    let mut props: HashMap<&str, Value> = HashMap::new();
    props.insert("progress", Value::from(progress));
    props.insert("progress-visible", Value::from(visible));
    props.insert("count", Value::from(count));
    props.insert("count-visible", Value::from(visible));
    let _ = conn.emit_signal(
        None::<&str>,
        ENTRY_PATH,
        ENTRY_IFACE,
        "Update",
        &(DESKTOP_URI, props),
    );
}

fn update(f: impl FnOnce(&mut HashMap<String, f64>)) {
    if let Ok(mut t) = tracker().lock() {
        f(&mut t.jobs);
        emit(&mut t);
    }
}

/// Hides progress and badge; called when the main window goes away so the dock is not left stale.
pub fn clear() {
    update(|jobs| jobs.clear());
}

pub fn init(app: &AppHandle) {
    app.listen("download-progress", |event| {
        let Ok(v) = serde_json::from_str::<serde_json::Value>(event.payload()) else { return };
        let (Some(id), Some(pct)) = (
            v.get("jobId").and_then(|x| x.as_str()),
            v.get("percentage").and_then(|x| x.as_f64()),
        ) else {
            return;
        };
        update(|jobs| {
            jobs.insert(id.to_string(), pct);
        });
    });
    app.listen("download-job-finished", |event| {
        let Ok(v) = serde_json::from_str::<serde_json::Value>(event.payload()) else { return };
        if let Some(id) = v.get("jobId").and_then(|x| x.as_str()) {
            update(|jobs| {
                jobs.remove(id);
            });
        }
    });
    app.listen("download-job-paused", |event| {
        let Ok(id) = serde_json::from_str::<String>(event.payload()) else { return };
        update(|jobs| {
            jobs.remove(&id);
        });
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn summarize_empty_hides() {
        assert_eq!(summarize(&HashMap::new()), (0.0, false, 0));
    }

    #[test]
    fn summarize_means_and_counts() {
        let jobs = HashMap::from([("a".to_string(), 20.0), ("b".to_string(), 60.0)]);
        let (p, visible, count) = summarize(&jobs);
        assert!((p - 0.4).abs() < 1e-9);
        assert!(visible);
        assert_eq!(count, 2);
    }

    #[test]
    fn summarize_clamps() {
        let jobs = HashMap::from([("a".to_string(), 250.0)]);
        assert_eq!(summarize(&jobs).0, 1.0);
    }
}
