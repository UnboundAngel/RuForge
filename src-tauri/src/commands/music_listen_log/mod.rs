use std::fs;
use std::path::Path;
use std::sync::{Mutex, OnceLock};

use chrono::Utc;
use serde::{Deserialize, Serialize};
use tauri::AppHandle;
use uuid::Uuid;

use super::music_playlists::write_atomic;

mod rebuild;
mod session;
mod store;

use rebuild::{prune_if_needed, prune_now, rebuild_snapshot_from_sources};
use session::{close_active_session, close_orphan_active_if_any};
use store::{
    data_dir, ensure_data_dir, ensure_integrity_cutover, legacy_path, read_active,
    read_snapshot_file, write_active,
};

const EVENTS_FILENAME: &str = "music-listen-events.jsonl";
const ACTIVE_FILENAME: &str = "music-listen-active.json";
const SNAPSHOT_FILENAME: &str = "music-listen-snapshot.json";
const ROLLUP_FILENAME: &str = "music-listen-rollup.json";
const INTEGRITY_FILENAME: &str = "music-listen-integrity.json";
const LEGACY_FILENAME: &str = "music-listen-legacy.json";
/// A closing session's event is the newest line, so a re-close only has to check the tail.
const DUPLICATE_SCAN_TAIL_BYTES: u64 = 64 * 1024;

const SCHEMA_V: i32 = 1;
const EVENT_SCHEMA_V_LEGACY: i32 = 1;
const EVENT_SCHEMA_V: i32 = 2;
const INTEGRITY_SCHEMA_V: i32 = 1;
const SNAPSHOT_STATS_CAP: usize = 500;
const SNAPSHOT_HISTORY_CAP: usize = 50;
const RAW_RETENTION_MS: i64 = 24 * 30 * 24 * 60 * 60 * 1000; // ~24 months
const RAW_RETENTION_MAX: usize = 100_000;

static LOG_MUTEX: OnceLock<Mutex<()>> = OnceLock::new();

fn log_mutex() -> &'static Mutex<()> {
    LOG_MUTEX.get_or_init(|| Mutex::new(()))
}

fn with_log_lock<T, F>(f: F) -> Result<T, String>
where
    F: FnOnce() -> Result<T, String>,
{
    let _guard = log_mutex().lock().map_err(|e| e.to_string())?;
    f()
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EndReason {
    Completed,
    Skipped,
    WallEndlessPick,
    ManualSwitch,
    AbandonedPaused,
}

impl EndReason {
    fn parse(s: &str) -> Option<Self> {
        match s {
            "completed" => Some(Self::Completed),
            "skipped" => Some(Self::Skipped),
            "wall_endless_pick" => Some(Self::WallEndlessPick),
            "manual_switch" => Some(Self::ManualSwitch),
            "abandoned_paused" => Some(Self::AbandonedPaused),
            _ => None,
        }
    }

    fn as_str(self) -> &'static str {
        match self {
            Self::Completed => "completed",
            Self::Skipped => "skipped",
            Self::WallEndlessPick => "wall_endless_pick",
            Self::ManualSwitch => "manual_switch",
            Self::AbandonedPaused => "abandoned_paused",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Surface {
    Main,
    MusicMini,
}

impl Surface {
    fn parse(s: &str) -> Option<Self> {
        match s {
            "main" => Some(Self::Main),
            "music_mini" => Some(Self::MusicMini),
            _ => None,
        }
    }

    fn as_str(self) -> &'static str {
        match self {
            Self::Main => "main",
            Self::MusicMini => "music_mini",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PlaySource {
    Folder,
    Library,
    Album,
    Liked,
    Explore,
    Unknown,
}

impl PlaySource {
    fn parse(s: &str) -> Option<Self> {
        match s {
            "folder" => Some(Self::Folder),
            "library" => Some(Self::Library),
            "album" => Some(Self::Album),
            "liked" => Some(Self::Liked),
            "explore" => Some(Self::Explore),
            "unknown" => Some(Self::Unknown),
            _ => None,
        }
    }

    #[allow(dead_code)]
    fn as_str(self) -> &'static str {
        match self {
            Self::Folder => "folder",
            Self::Library => "library",
            Self::Album => "album",
            Self::Liked => "liked",
            Self::Explore => "explore",
            Self::Unknown => "unknown",
        }
    }

    fn validate_opt(s: &Option<String>) -> Result<(), String> {
        if let Some(ref v) = s {
            Self::parse(v).ok_or_else(|| format!("Invalid source: {v}"))?;
        }
        Ok(())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListenTrackMeta {
    pub identity_key: String,
    pub path: Option<String>,
    pub title: Option<String>,
    pub artist: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TrackPlayedEvent {
    v: i32,
    id: String,
    #[serde(rename = "type")]
    event_type: String,
    identity_key: String,
    started_at: i64,
    ended_at: i64,
    end_reason: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    artist: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    listened_sec: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    surface: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    source: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    was_liked: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ActiveSession {
    id: String,
    identity_key: String,
    started_at: i64,
    listened_sec: f64,
    last_tick_at: i64,
    surface: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    artist: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    source: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    was_liked: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListenStatRow {
    pub identity_key: String,
    pub path: String,
    pub title: String,
    pub artist: String,
    pub play_count: u32,
    pub listen_time_sec: f64,
    pub last_played: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayHistoryRow {
    pub path: String,
    pub identity_key: String,
    pub title: String,
    pub artist: String,
    pub played_at: i64,
    pub play_count: u32,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListenSnapshot {
    pub v: i32,
    pub stats: Vec<ListenStatRow>,
    pub history: Vec<PlayHistoryRow>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RollupBucket {
    date: String,
    identity_key: String,
    listen_sec: f64,
    play_count: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct EventOrder {
    started_at: i64,
    id: String,
}

impl EventOrder {
    fn of(event: &TrackPlayedEvent) -> Self {
        Self {
            started_at: event.started_at,
            id: event.id.clone(),
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct RollupFile {
    v: i32,
    buckets: Vec<RollupBucket>,
    /// Every event ordered at or before this is already counted in `buckets`, even if a crash
    /// left it in the events file.
    #[serde(default, rename = "rolledThrough", skip_serializing_if = "Option::is_none")]
    rolled_through: Option<EventOrder>,
}

impl RollupFile {
    fn already_rolled(&self, event: &TrackPlayedEvent) -> bool {
        self.rolled_through
            .as_ref()
            .is_some_and(|w| EventOrder::of(event) <= *w)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LegacyStatImport {
    pub identity_key: String,
    pub path: String,
    pub title: String,
    pub artist: String,
    pub play_count: u32,
    pub listen_time_sec: f64,
    pub last_played: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LegacyHistoryImport {
    pub path: String,
    pub identity_key: String,
    pub title: String,
    pub artist: String,
    pub played_at: i64,
    pub play_count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListenIntegrity {
    pub v: i32,
    pub stats_trustworthy_after_ms: i64,
}

/// Crash recovery only: call once per process start, not during playback.
pub fn music_listen_startup_housekeeping(app: &AppHandle) -> Result<(), String> {
    with_log_lock(|| {
        let dir = data_dir(app)?;
        ensure_integrity_cutover(&dir)?;
        close_orphan_active_if_any(&dir)?;
        if let Err(e) = prune_now(&dir) {
            log::warn!("listen log: startup prune skipped: {e}");
        }
        Ok(())
    })
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListenBeginResult {
    pub event_id: String,
}

#[tauri::command]
pub fn music_listen_begin(
    app: AppHandle,
    meta: ListenTrackMeta,
    surface: String,
    source: Option<String>,
    was_liked: Option<bool>,
    started_at: Option<i64>,
) -> Result<ListenBeginResult, String> {
    with_log_lock(|| {
        let dir = data_dir(&app)?;
        prune_if_needed(&dir);

        if meta.identity_key.trim().is_empty() {
            return Err("identityKey is required".to_string());
        }
        let surface_parsed = Surface::parse(&surface).ok_or_else(|| format!("Invalid surface: {surface}"))?;
        PlaySource::validate_opt(&source)?;

        if let Some(active) = read_active(&dir)? {
            if active.identity_key != meta.identity_key {
                let ended_at = active.last_tick_at.max(active.started_at);
                close_active_session(&dir, active, EndReason::ManualSwitch, ended_at)?;
            } else {
                return Ok(ListenBeginResult {
                    event_id: active.id,
                });
            }
        }

        let now = started_at.unwrap_or_else(|| Utc::now().timestamp_millis());
        let session = ActiveSession {
            id: Uuid::new_v4().to_string(),
            identity_key: meta.identity_key,
            started_at: now,
            listened_sec: 0.0,
            last_tick_at: now,
            surface: surface_parsed.as_str().to_string(),
            path: meta.path,
            title: meta.title,
            artist: meta.artist,
            source,
            was_liked,
        };
        write_active(&dir, &session)?;
        Ok(ListenBeginResult {
            event_id: session.id,
        })
    })
}

#[tauri::command]
pub fn music_listen_transfer(app: AppHandle, surface: String) -> Result<(), String> {
    with_log_lock(|| {
        let dir = data_dir(&app)?;
        let surface_parsed = Surface::parse(&surface).ok_or_else(|| format!("Invalid surface: {surface}"))?;
        let mut active = read_active(&dir)?.ok_or_else(|| "No active listen session".to_string())?;
        active.surface = surface_parsed.as_str().to_string();
        active.last_tick_at = Utc::now().timestamp_millis();
        write_active(&dir, &active)
    })
}

#[tauri::command]
pub fn music_listen_accumulate(
    app: AppHandle,
    event_id: String,
    listened_sec: f64,
    last_tick_at: i64,
) -> Result<(), String> {
    with_log_lock(|| {
        let dir = data_dir(&app)?;
        let mut active = read_active(&dir)?.ok_or_else(|| "No active listen session".to_string())?;
        if active.id != event_id {
            return Err("Active session id mismatch".to_string());
        }
        let delta = listened_sec.max(0.0);
        if delta <= 0.0 {
            return Ok(());
        }
        active.listened_sec += delta;
        active.last_tick_at = last_tick_at.max(active.started_at);
        write_active(&dir, &active)
    })
}

#[tauri::command]
pub fn music_listen_end(
    app: AppHandle,
    event_id: String,
    end_reason: String,
    listened_sec: Option<f64>,
    ended_at: Option<i64>,
) -> Result<(), String> {
    let _ = listened_sec;
    with_log_lock(|| {
        let dir = data_dir(&app)?;
        let reason = EndReason::parse(&end_reason).ok_or_else(|| format!("Invalid endReason: {end_reason}"))?;
        let active = read_active(&dir)?.ok_or_else(|| "No active listen session".to_string())?;
        if active.id != event_id {
            return Err("Active session id mismatch".to_string());
        }
        let ended = ended_at.unwrap_or_else(|| Utc::now().timestamp_millis());
        close_active_session(&dir, active, reason, ended)?;
        prune_if_needed(&dir);
        Ok(())
    })
}

#[tauri::command]
pub fn music_listen_get_integrity(app: AppHandle) -> Result<ListenIntegrity, String> {
    with_log_lock(|| ensure_integrity_cutover(&data_dir(&app)?))
}

#[tauri::command]
pub fn music_listen_get_snapshot(app: AppHandle) -> Result<ListenSnapshot, String> {
    with_log_lock(|| read_snapshot_file(&data_dir(&app)?))
}

#[tauri::command]
pub fn music_listen_rebuild_snapshot(app: AppHandle) -> Result<ListenSnapshot, String> {
    with_log_lock(|| rebuild_snapshot_from_sources(&data_dir(&app)?))
}

#[tauri::command]
pub fn music_listen_import_legacy(
    app: AppHandle,
    stats: Vec<LegacyStatImport>,
    history: Vec<LegacyHistoryImport>,
) -> Result<ListenSnapshot, String> {
    // History is derived from stats on every rebuild.
    let _ = history;
    with_log_lock(|| import_legacy_stats(&data_dir(&app)?, stats))
}

/// Legacy stats get their own file so every rebuild from the log keeps them.
fn import_legacy_stats(dir: &Path, stats: Vec<LegacyStatImport>) -> Result<ListenSnapshot, String> {
    ensure_data_dir(dir)?;
    let rows: Vec<ListenStatRow> = stats
        .into_iter()
        .map(|s| ListenStatRow {
            identity_key: s.identity_key,
            path: s.path,
            title: s.title,
            artist: s.artist,
            play_count: s.play_count,
            listen_time_sec: s.listen_time_sec.max(0.0),
            last_played: s.last_played,
        })
        .collect();
    let raw = serde_json::to_string(&rows).map_err(|e| e.to_string())?;
    write_atomic(&legacy_path(dir), &raw)?;
    rebuild_snapshot_from_sources(dir)
}

#[tauri::command]
pub fn music_listen_clear(app: AppHandle) -> Result<(), String> {
    with_log_lock(|| {
        let dir = data_dir(&app)?;
        for name in [
            EVENTS_FILENAME,
            ACTIVE_FILENAME,
            SNAPSHOT_FILENAME,
            ROLLUP_FILENAME,
            LEGACY_FILENAME,
        ] {
            let path = dir.join(name);
            if path.is_file() {
                fs::remove_file(path).map_err(|e| e.to_string())?;
            }
        }
        Ok(())
    })
}

#[cfg(test)]
mod tests {
    use super::rebuild::{count_event_lines, parse_events_jsonl, prune_old_events};
    use super::session::{build_event_from_active, validate_closed_event};
    use super::store::{
        active_path, append_event_line, events_path, integrity_path, read_integrity, read_rollup,
        snapshot_path,
    };
    use super::*;
    use chrono::Utc;
    use std::fs::OpenOptions;
    use std::io::Write;
    use tempfile::tempdir;

    fn sample_meta(key: &str) -> ListenTrackMeta {
        ListenTrackMeta {
            identity_key: key.to_string(),
            path: Some(format!("/music/{key}.mp3")),
            title: Some("Track".to_string()),
            artist: Some("Artist".to_string()),
        }
    }

    fn open_session(
        dir: &Path,
        event_id: &str,
        meta: &ListenTrackMeta,
        surface: Surface,
        started_at: i64,
    ) -> Result<(), String> {
        let session = ActiveSession {
            id: event_id.to_string(),
            identity_key: meta.identity_key.clone(),
            started_at,
            listened_sec: 0.0,
            last_tick_at: started_at,
            surface: surface.as_str().to_string(),
            path: meta.path.clone(),
            title: meta.title.clone(),
            artist: meta.artist.clone(),
            source: Some(PlaySource::Library.as_str().to_string()),
            was_liked: Some(false),
        };
        write_active(dir, &session)
    }

    fn transfer_surface(dir: &Path, surface: Surface) -> Result<(), String> {
        let mut active = read_active(dir)?.ok_or_else(|| "No active session".to_string())?;
        active.surface = surface.as_str().to_string();
        active.last_tick_at = active.last_tick_at.saturating_add(1000);
        write_active(dir, &active)
    }

    fn accumulate_session(dir: &Path, delta: f64, last_tick_at: i64) -> Result<(), String> {
        let mut active = read_active(dir)?.ok_or_else(|| "No active session".to_string())?;
        let delta = delta.max(0.0);
        if delta <= 0.0 {
            return Ok(());
        }
        active.listened_sec += delta;
        active.last_tick_at = last_tick_at.max(active.started_at);
        write_active(dir, &active)
    }

    fn end_session(
        dir: &Path,
        reason: EndReason,
        listened_sec: f64,
        ended_at: i64,
    ) -> Result<TrackPlayedEvent, String> {
        let active = read_active(dir)?.ok_or_else(|| "No active session".to_string())?;
        let mut session = active;
        session.listened_sec = listened_sec;
        close_active_session(dir, session, reason, ended_at)
    }

    fn end_session_as_client(dir: &Path, reason: EndReason, ended_at: i64) -> Result<TrackPlayedEvent, String> {
        let active = read_active(dir)?.ok_or_else(|| "No active session".to_string())?;
        close_active_session(dir, active, reason, ended_at)
    }

    fn read_events(dir: &Path) -> Vec<TrackPlayedEvent> {
        parse_events_jsonl(dir).unwrap_or_default()
    }

    #[test]
    fn append_and_rebuild_snapshot() {
        let dir = tempdir().unwrap();
        let path = dir.path();

        let event = TrackPlayedEvent {
            v: EVENT_SCHEMA_V_LEGACY,
            id: "test-id".to_string(),
            event_type: "track_played".to_string(),
            identity_key: "id:abc".to_string(),
            started_at: 1_700_000_000_000,
            ended_at: 1_700_000_120_000,
            end_reason: "completed".to_string(),
            path: Some("/music/a.mp3".to_string()),
            title: Some("A".to_string()),
            artist: Some("Artist".to_string()),
            listened_sec: Some(120.0),
            surface: Some("main".to_string()),
            source: None,
            was_liked: None,
        };
        assert!(validate_closed_event(&event));
        append_event_line(path, &event).unwrap();
        let snap = rebuild_snapshot_from_sources(path).unwrap();
        assert_eq!(snap.stats.len(), 1);
        assert_eq!(snap.stats[0].play_count, 1);
        assert_eq!(snap.stats[0].listen_time_sec, 120.0);
        assert_eq!(snap.stats[0].last_played, 1_700_000_120_000);
    }

    #[test]
    fn verify_main_play_writes_jsonl() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        let meta = sample_meta("id:main-track");
        open_session(path, "evt-main", &meta, Surface::Main, 1_700_000_000_000).unwrap();
        end_session(path, EndReason::Completed, 95.0, 1_700_000_095_000).unwrap();

        let events = read_events(path);
        assert_eq!(events.len(), 1);
        assert_eq!(events[0].end_reason, "completed");
        assert_eq!(events[0].surface.as_deref(), Some("main"));
        assert!(events_path(path).is_file());
        assert!(snapshot_path(path).is_file());
    }

    #[test]
    fn verify_mini_session_writes_jsonl() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        let meta = sample_meta("id:mini-track");
        open_session(path, "evt-mini", &meta, Surface::MusicMini, 1_700_000_100_000).unwrap();
        end_session(path, EndReason::Completed, 42.0, 1_700_000_142_000).unwrap();

        let events = read_events(path);
        assert_eq!(events.len(), 1);
        assert_eq!(events[0].surface.as_deref(), Some("music_mini"));
    }

    #[test]
    fn verify_handoff_single_event_no_double_count() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        let meta = sample_meta("id:handoff-track");
        open_session(path, "evt-handoff", &meta, Surface::Main, 1_700_000_200_000).unwrap();
        transfer_surface(path, Surface::MusicMini).unwrap();
        transfer_surface(path, Surface::Main).unwrap();
        end_session(path, EndReason::Completed, 180.0, 1_700_000_380_000).unwrap();

        let events = read_events(path);
        assert_eq!(events.len(), 1, "handoff must produce one JSONL line");
        let snap = read_snapshot_file(path).unwrap();
        assert_eq!(snap.stats.len(), 1);
        assert_eq!(snap.stats[0].play_count, 1);
    }

    #[test]
    fn verify_skip_and_wall_end_reasons() {
        let dir = tempdir().unwrap();
        let path = dir.path();

        open_session(path, "evt-skip", &sample_meta("id:skip"), Surface::Main, 1_700_000_300_000)
            .unwrap();
        end_session(path, EndReason::Skipped, 8.0, 1_700_000_308_000).unwrap();

        open_session(path, "evt-wall", &sample_meta("id:wall"), Surface::Main, 1_700_000_400_000)
            .unwrap();
        end_session(
            path,
            EndReason::WallEndlessPick,
            210.0,
            1_700_000_610_000,
        )
        .unwrap();

        let events = read_events(path);
        assert_eq!(events.len(), 2);
        assert_eq!(events[0].end_reason, "skipped");
        assert_eq!(events[1].end_reason, "wall_endless_pick");
    }

    #[test]
    fn verify_orphan_zero_progress_discarded_not_logged() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        open_session(path, "evt-orphan", &sample_meta("id:orphan"), Surface::Main, 1_700_000_500_000)
            .unwrap();
        close_orphan_active_if_any(path).unwrap();

        assert_eq!(read_events(path).len(), 0);
        assert!(!active_path(path).exists());
    }

    #[test]
    fn verify_orphan_with_listen_time_logged_abandoned_paused() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        open_session(
            path,
            "evt-orphan-heard",
            &sample_meta("id:orphan-heard"),
            Surface::Main,
            1_700_000_550_000,
        )
        .unwrap();
        let mut active = read_active(path).unwrap().unwrap();
        active.listened_sec = 22.0;
        active.last_tick_at = active.started_at + 22_000;
        write_active(path, &active).unwrap();
        close_orphan_active_if_any(path).unwrap();

        let events = read_events(path);
        assert_eq!(events.len(), 1);
        assert_eq!(events[0].end_reason, "abandoned_paused");
        assert_eq!(events[0].listened_sec, Some(22.0));
    }

    #[test]
    fn verify_rebuild_snapshot_recovery() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        open_session(path, "evt-rebuild", &sample_meta("id:rebuild"), Surface::Main, 1_700_000_600_000)
            .unwrap();
        end_session(path, EndReason::Completed, 60.0, 1_700_000_660_000).unwrap();
        fs::remove_file(snapshot_path(path)).unwrap();

        let snap = rebuild_snapshot_from_sources(path).unwrap();
        assert_eq!(snap.stats.len(), 1);
        assert_eq!(snap.stats[0].play_count, 1);
        assert!(snapshot_path(path).is_file());
    }

    #[test]
    fn verify_concurrent_handoff_stress() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        open_session(
            path,
            "evt-stress",
            &sample_meta("id:stress"),
            Surface::Main,
            1_700_000_700_000,
        )
        .unwrap();
        for i in 0..20 {
            let surface = if i % 2 == 0 {
                Surface::MusicMini
            } else {
                Surface::Main
            };
            transfer_surface(path, surface).unwrap();
        }
        end_session(path, EndReason::Completed, 30.0, 1_700_000_730_000).unwrap();
        assert_eq!(read_events(path).len(), 1);
    }

    #[test]
    fn verify_multi_flush_accumulates_total() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        let started = 1_700_001_000_000_i64;
        open_session(path, "evt-multi", &sample_meta("id:multi"), Surface::Main, started).unwrap();
        accumulate_session(path, 15.0, started + 15_000).unwrap();
        accumulate_session(path, 15.0, started + 30_000).unwrap();
        accumulate_session(path, 12.0, started + 42_000).unwrap();
        let event = end_session_as_client(path, EndReason::Completed, started + 42_000).unwrap();

        assert_eq!(event.v, EVENT_SCHEMA_V);
        assert_eq!(event.listened_sec, Some(42.0));
        let snap = read_snapshot_file(path).unwrap();
        assert_eq!(snap.stats[0].listen_time_sec, 42.0);
    }

    #[test]
    fn verify_end_after_flush_preserves_total() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        let started = 1_700_001_100_000_i64;
        open_session(path, "evt-flush-end", &sample_meta("id:flush-end"), Surface::Main, started)
            .unwrap();
        accumulate_session(path, 30.0, started + 30_000).unwrap();
        accumulate_session(path, 0.0, started + 30_001).unwrap();
        let event = end_session_as_client(path, EndReason::Completed, started + 30_000).unwrap();

        assert_eq!(event.listened_sec, Some(30.0));
    }

    #[test]
    fn verify_integrity_cutover_survives_clear_and_rebuild() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        let integrity = ensure_integrity_cutover(path).unwrap();
        open_session(path, "evt-int", &sample_meta("id:int"), Surface::Main, 1_700_001_200_000)
            .unwrap();
        end_session(path, EndReason::Completed, 5.0, 1_700_001_205_000).unwrap();
        rebuild_snapshot_from_sources(path).unwrap();

        for name in [EVENTS_FILENAME, ACTIVE_FILENAME, SNAPSHOT_FILENAME, ROLLUP_FILENAME] {
            let p = path.join(name);
            if p.is_file() {
                fs::remove_file(p).unwrap();
            }
        }
        assert!(integrity_path(path).is_file());
        let after = read_integrity(path).unwrap();
        assert_eq!(
            after.stats_trustworthy_after_ms,
            integrity.stats_trustworthy_after_ms
        );
        ensure_integrity_cutover(path).unwrap();
        let again = read_integrity(path).unwrap();
        assert_eq!(
            again.stats_trustworthy_after_ms,
            integrity.stats_trustworthy_after_ms
        );
    }

    fn event(id: &str, key: &str, started_at: i64) -> TrackPlayedEvent {
        TrackPlayedEvent {
            v: EVENT_SCHEMA_V,
            id: id.to_string(),
            event_type: "track_played".to_string(),
            identity_key: key.to_string(),
            started_at,
            ended_at: started_at + 10_000,
            end_reason: "completed".to_string(),
            path: Some(format!("/music/{key}.mp3")),
            title: Some("T".to_string()),
            artist: Some("A".to_string()),
            listened_sec: Some(10.0),
            surface: Some("main".to_string()),
            source: None,
            was_liked: None,
        }
    }

    fn play(dir: &Path, id: &str, key: &str, started_at: i64) {
        open_session(dir, id, &sample_meta(key), Surface::Main, started_at).unwrap();
        end_session(dir, EndReason::Completed, 10.0, started_at + 10_000).unwrap();
    }

    fn plays_of(snapshot: &ListenSnapshot, key: &str) -> u32 {
        snapshot
            .stats
            .iter()
            .find(|r| r.identity_key == key)
            .map_or(0, |r| r.play_count)
    }

    #[test]
    fn corrupt_snapshot_neither_blocks_tracking_nor_duplicates_events() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        fs::write(snapshot_path(path), "{").unwrap();
        play(path, "e1", "id:a", 1_700_000_000_000);
        play(path, "e2", "id:b", 1_700_000_100_000);
        play(path, "e3", "id:a", 1_700_000_200_000);

        assert_eq!(read_events(path).len(), 3);
        assert!(!active_path(path).exists());
        let snap = read_snapshot_file(path).unwrap();
        assert_eq!(plays_of(&snap, "id:a"), 2);
        assert_eq!(plays_of(&snap, "id:b"), 1);
    }

    #[test]
    fn failed_snapshot_write_still_closes_the_session() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        fs::create_dir_all(snapshot_path(path)).unwrap();
        play(path, "e1", "id:a", 1_700_000_000_000);
        assert!(!active_path(path).exists(), "session must be closed");
        assert_eq!(read_events(path).len(), 1);

        fs::remove_dir_all(snapshot_path(path)).unwrap();
        play(path, "e2", "id:a", 1_700_000_100_000);
        assert_eq!(read_events(path).len(), 2);
        assert_eq!(plays_of(&read_snapshot_file(path).unwrap(), "id:a"), 2);
    }

    #[test]
    fn reclosing_after_a_crash_before_clear_does_not_duplicate() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        open_session(path, "e1", &sample_meta("id:a"), Surface::Main, 1_700_000_000_000).unwrap();
        let mut active = read_active(path).unwrap().unwrap();
        active.listened_sec = 20.0;
        active.last_tick_at = active.started_at + 20_000;
        write_active(path, &active).unwrap();
        append_event_line(path, &build_event_from_active(&active, EndReason::Completed, active.last_tick_at))
            .unwrap();

        close_orphan_active_if_any(path).unwrap();
        assert_eq!(read_events(path).len(), 1);
        assert!(!active_path(path).exists());
        assert_eq!(plays_of(&read_snapshot_file(path).unwrap(), "id:a"), 1);
    }

    #[test]
    fn corrupt_active_session_does_not_disable_tracking() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        fs::write(active_path(path), "{\"id\":").unwrap();
        close_orphan_active_if_any(path).unwrap();
        play(path, "e1", "id:a", 1_700_000_000_000);
        assert_eq!(read_events(path).len(), 1);
    }

    #[test]
    fn missing_newline_is_repaired_before_appending() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        let first = serde_json::to_string(&event("e1", "id:a", 1_700_000_000_000)).unwrap();
        fs::write(events_path(path), first).unwrap();
        append_event_line(path, &event("e2", "id:b", 1_700_000_100_000)).unwrap();
        assert_eq!(read_events(path).len(), 2);

        let raw = fs::read_to_string(events_path(path)).unwrap();
        fs::write(events_path(path), format!("{raw}{{\"v\":2,\"id\":\"torn")).unwrap();
        append_event_line(path, &event("e3", "id:c", 1_700_000_200_000)).unwrap();
        let ids: Vec<String> = read_events(path).into_iter().map(|e| e.id).collect();
        assert_eq!(ids, vec!["e1", "e2", "e3"]);
    }

    #[test]
    fn duplicate_lines_in_the_log_count_once() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        let line = serde_json::to_string(&event("e1", "id:a", 1_700_000_000_000)).unwrap();
        fs::write(events_path(path), format!("{line}\n{line}\ngarbage\n")).unwrap();
        let snap = rebuild_snapshot_from_sources(path).unwrap();
        assert_eq!(plays_of(&snap, "id:a"), 1);
    }

    #[test]
    fn rebuild_after_a_corrupt_line_keeps_imported_legacy_stats() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        import_legacy_stats(
            path,
            vec![LegacyStatImport {
                identity_key: "id:old".to_string(),
                path: "/music/old.mp3".to_string(),
                title: "Old".to_string(),
                artist: "A".to_string(),
                play_count: 7,
                listen_time_sec: 700.0,
                last_played: 1_600_000_000_000,
            }],
        )
        .unwrap();
        let now = Utc::now().timestamp_millis();
        play(path, "e1", "id:old", now - 60_000);
        assert_eq!(plays_of(&read_snapshot_file(path).unwrap(), "id:old"), 8);

        let mut f = OpenOptions::new().append(true).open(events_path(path)).unwrap();
        f.write_all(b"garbage\n").unwrap();
        drop(f);
        prune_old_events(path).unwrap();
        assert_eq!(count_event_lines(path).unwrap(), 1, "garbage line pruned");
        assert_eq!(plays_of(&read_snapshot_file(path).unwrap(), "id:old"), 8);
        assert_eq!(plays_of(&rebuild_snapshot_from_sources(path).unwrap(), "id:old"), 8);
    }

    #[test]
    fn prune_crash_between_rollup_and_events_write_does_not_double_count() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        let now = Utc::now().timestamp_millis();
        for (i, started) in [1_000_000_i64, 2_000_000, 3_000_000].into_iter().enumerate() {
            append_event_line(path, &event(&format!("old{i}"), "id:a", started)).unwrap();
        }
        append_event_line(path, &event("new", "id:a", now - 60_000)).unwrap();
        let before_prune = fs::read_to_string(events_path(path)).unwrap();

        prune_old_events(path).unwrap();
        let expected = plays_of(&rebuild_snapshot_from_sources(path).unwrap(), "id:a");
        assert_eq!(expected, 4);
        let pruned_events = fs::read_to_string(events_path(path)).unwrap();

        fs::write(events_path(path), &before_prune).unwrap();
        assert_eq!(plays_of(&rebuild_snapshot_from_sources(path).unwrap(), "id:a"), 4);

        prune_old_events(path).unwrap();
        assert_eq!(fs::read_to_string(events_path(path)).unwrap(), pruned_events);
        let rolled: u32 = read_rollup(path).unwrap().buckets.iter().map(|b| b.play_count).sum();
        assert_eq!(rolled, 3);
        assert_eq!(plays_of(&read_snapshot_file(path).unwrap(), "id:a"), 4);
    }
}
