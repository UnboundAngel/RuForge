use std::fs::{self, OpenOptions};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};

use chrono::Utc;
use tauri::{AppHandle, Manager};

use crate::commands::music_playlists::write_atomic;

use super::rebuild::rebuild_snapshot_from_sources;
use super::{
    ActiveSession, ListenIntegrity, ListenSnapshot, ListenStatRow, RollupFile, TrackPlayedEvent,
    ACTIVE_FILENAME, DUPLICATE_SCAN_TAIL_BYTES, EVENTS_FILENAME, INTEGRITY_FILENAME,
    INTEGRITY_SCHEMA_V, LEGACY_FILENAME, ROLLUP_FILENAME, SCHEMA_V, SNAPSHOT_FILENAME,
};

pub(super) fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map_err(|e| e.to_string())
}

pub(super) fn events_path(dir: &Path) -> PathBuf {
    dir.join(EVENTS_FILENAME)
}

pub(super) fn active_path(dir: &Path) -> PathBuf {
    dir.join(ACTIVE_FILENAME)
}

pub(super) fn snapshot_path(dir: &Path) -> PathBuf {
    dir.join(SNAPSHOT_FILENAME)
}

pub(super) fn rollup_path(dir: &Path) -> PathBuf {
    dir.join(ROLLUP_FILENAME)
}

pub(super) fn integrity_path(dir: &Path) -> PathBuf {
    dir.join(INTEGRITY_FILENAME)
}

pub(super) fn legacy_path(dir: &Path) -> PathBuf {
    dir.join(LEGACY_FILENAME)
}

pub(super) fn read_integrity(dir: &Path) -> Result<ListenIntegrity, String> {
    let path = integrity_path(dir);
    if !path.is_file() {
        return Err("Listen integrity file missing".to_string());
    }
    let raw = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    serde_json::from_str(&raw).map_err(|e| format!("Invalid listen integrity: {e}"))
}

fn write_integrity(dir: &Path, integrity: &ListenIntegrity) -> Result<(), String> {
    ensure_data_dir(dir)?;
    let raw = serde_json::to_string(integrity).map_err(|e| e.to_string())?;
    write_atomic(&integrity_path(dir), &raw)
}

/// Set once on first post-fix startup. Never overwritten; survives clear/rebuild.
pub(super) fn ensure_integrity_cutover(dir: &Path) -> Result<ListenIntegrity, String> {
    if integrity_path(dir).is_file() {
        return read_integrity(dir);
    }
    let integrity = ListenIntegrity {
        v: INTEGRITY_SCHEMA_V,
        stats_trustworthy_after_ms: Utc::now().timestamp_millis(),
    };
    write_integrity(dir, &integrity)?;
    Ok(integrity)
}

pub(super) fn ensure_data_dir(dir: &Path) -> Result<(), String> {
    fs::create_dir_all(dir).map_err(|e| e.to_string())
}

pub(super) fn read_active(dir: &Path) -> Result<Option<ActiveSession>, String> {
    let path = active_path(dir);
    if !path.is_file() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    match serde_json::from_str(&raw) {
        Ok(session) => Ok(Some(session)),
        Err(e) => {
            log::warn!("listen log: discarded unreadable active session: {e}");
            let _ = fs::remove_file(&path);
            Ok(None)
        }
    }
}

pub(super) fn write_active(dir: &Path, session: &ActiveSession) -> Result<(), String> {
    ensure_data_dir(dir)?;
    let raw = serde_json::to_string(session).map_err(|e| e.to_string())?;
    write_atomic(&active_path(dir), &raw)
}

pub(super) fn clear_active(dir: &Path) -> Result<(), String> {
    let path = active_path(dir);
    if path.is_file() {
        fs::remove_file(path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub(super) fn append_event_line(dir: &Path, event: &TrackPlayedEvent) -> Result<(), String> {
    ensure_data_dir(dir)?;
    let mut out = String::new();
    let mut file = OpenOptions::new()
        .create(true)
        .read(true)
        .append(true)
        .open(events_path(dir))
        .map_err(|e| e.to_string())?;
    let len = file.metadata().map_err(|e| e.to_string())?.len();
    if len > 0 {
        let mut last = [0u8; 1];
        file.seek(SeekFrom::Start(len - 1))
            .and_then(|_| file.read_exact(&mut last))
            .map_err(|e| e.to_string())?;
        if last[0] != b'\n' {
            out.push('\n');
        }
    }
    out.push_str(&serde_json::to_string(event).map_err(|e| e.to_string())?);
    out.push('\n');
    file.write_all(out.as_bytes()).map_err(|e| e.to_string())
}

pub(super) fn event_already_logged(dir: &Path, id: &str) -> Result<bool, String> {
    let path = events_path(dir);
    if !path.is_file() {
        return Ok(false);
    }
    let mut file = fs::File::open(&path).map_err(|e| e.to_string())?;
    let len = file.metadata().map_err(|e| e.to_string())?.len();
    let start = len.saturating_sub(DUPLICATE_SCAN_TAIL_BYTES);
    let mut tail = Vec::new();
    file.seek(SeekFrom::Start(start))
        .and_then(|_| file.read_to_end(&mut tail))
        .map_err(|e| e.to_string())?;
    Ok(String::from_utf8_lossy(&tail).lines().any(|line| {
        serde_json::from_str::<TrackPlayedEvent>(line.trim()).is_ok_and(|ev| ev.id == id)
    }))
}

/// `Ok(None)` when the snapshot is missing or unreadable and must be rebuilt from the log.
pub(super) fn read_snapshot_file_opt(dir: &Path) -> Result<Option<ListenSnapshot>, String> {
    let path = snapshot_path(dir);
    if !path.is_file() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    match serde_json::from_str(&raw) {
        Ok(snapshot) => Ok(Some(snapshot)),
        Err(e) => {
            log::warn!("listen log: unreadable snapshot, rebuilding: {e}");
            Ok(None)
        }
    }
}

pub(super) fn read_snapshot_file(dir: &Path) -> Result<ListenSnapshot, String> {
    match read_snapshot_file_opt(dir)? {
        Some(snapshot) => Ok(snapshot),
        None => rebuild_snapshot_from_sources(dir),
    }
}

pub(super) fn write_snapshot_file(dir: &Path, snapshot: &ListenSnapshot) -> Result<(), String> {
    ensure_data_dir(dir)?;
    let raw = serde_json::to_string(snapshot).map_err(|e| e.to_string())?;
    write_atomic(&snapshot_path(dir), &raw)
}

pub(super) fn read_rollup(dir: &Path) -> Result<RollupFile, String> {
    let path = rollup_path(dir);
    if !path.is_file() {
        return Ok(RollupFile {
            v: SCHEMA_V,
            ..Default::default()
        });
    }
    let raw = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    serde_json::from_str(&raw).map_err(|e| format!("Invalid rollup: {e}"))
}

pub(super) fn write_rollup(dir: &Path, rollup: &RollupFile) -> Result<(), String> {
    ensure_data_dir(dir)?;
    let raw = serde_json::to_string(rollup).map_err(|e| e.to_string())?;
    write_atomic(&rollup_path(dir), &raw)
}

pub(super) fn read_legacy_stats(dir: &Path) -> Vec<ListenStatRow> {
    let path = legacy_path(dir);
    let Ok(raw) = fs::read_to_string(&path) else {
        return Vec::new();
    };
    serde_json::from_str(&raw).unwrap_or_else(|e| {
        log::warn!("listen log: unreadable legacy stats: {e}");
        Vec::new()
    })
}
