use std::fs;
use std::path::Path;

use super::rebuild::{rebuild_history_from_stats, rebuild_snapshot_from_sources};
use super::store::{
    append_event_line, clear_active, event_already_logged, read_active, read_snapshot_file_opt,
    snapshot_path, write_snapshot_file,
};
use super::{
    ActiveSession, EndReason, ListenStatRow, TrackPlayedEvent, EVENT_SCHEMA_V,
    EVENT_SCHEMA_V_LEGACY, SCHEMA_V, SNAPSHOT_STATS_CAP,
};

pub(super) fn validate_closed_event(event: &TrackPlayedEvent) -> bool {
    if event.v != EVENT_SCHEMA_V_LEGACY && event.v != EVENT_SCHEMA_V {
        return false;
    }
    if event.event_type != "track_played" {
        return false;
    }
    if event.id.is_empty() || event.identity_key.is_empty() {
        return false;
    }
    if event.started_at <= 0 || event.ended_at <= 0 {
        return false;
    }
    EndReason::parse(&event.end_reason).is_some()
}

pub(super) fn build_event_from_active(active: &ActiveSession, end_reason: EndReason, ended_at: i64) -> TrackPlayedEvent {
    TrackPlayedEvent {
        v: EVENT_SCHEMA_V,
        id: active.id.clone(),
        event_type: "track_played".to_string(),
        identity_key: active.identity_key.clone(),
        started_at: active.started_at,
        ended_at,
        end_reason: end_reason.as_str().to_string(),
        path: active.path.clone(),
        title: active.title.clone(),
        artist: active.artist.clone(),
        listened_sec: Some(active.listened_sec.max(0.0)),
        surface: Some(active.surface.clone()),
        source: active.source.clone(),
        was_liked: active.was_liked,
    }
}

pub(super) fn close_active_session(
    dir: &Path,
    active: ActiveSession,
    end_reason: EndReason,
    ended_at: i64,
) -> Result<TrackPlayedEvent, String> {
    let mut session = active;
    session.last_tick_at = ended_at;
    let event = build_event_from_active(&session, end_reason, ended_at);
    if !validate_closed_event(&event) {
        return Err("Refusing to write malformed listen event".to_string());
    }
    let relogged = event_already_logged(dir, &event.id)?;
    if !relogged {
        append_event_line(dir, &event)?;
    }
    clear_active(dir)?;
    let snapshot_result = if relogged {
        rebuild_snapshot_from_sources(dir).map(|_| ())
    } else {
        apply_event_to_snapshot(dir, &event)
    };
    if let Err(e) = snapshot_result {
        // The log already holds the event; a missing snapshot is rebuilt on the next read.
        log::warn!("listen log: snapshot update failed, will rebuild: {e}");
        let _ = fs::remove_file(snapshot_path(dir));
    }
    Ok(event)
}

/// Expects `event` to be in the log already, so a rebuild must not apply it a second time.
fn apply_event_to_snapshot(dir: &Path, event: &TrackPlayedEvent) -> Result<(), String> {
    let Some(mut snapshot) = read_snapshot_file_opt(dir)? else {
        return rebuild_snapshot_from_sources(dir).map(|_| ());
    };
    snapshot.v = SCHEMA_V;

    let path = event.path.clone().unwrap_or_default();
    let title = event.title.clone().unwrap_or_default();
    let artist = event.artist.clone().unwrap_or_default();
    let listened = event.listened_sec.unwrap_or(0.0).max(0.0);

    if let Some(row) = snapshot
        .stats
        .iter_mut()
        .find(|r| r.identity_key == event.identity_key)
    {
        row.play_count = row.play_count.saturating_add(1);
        row.listen_time_sec += listened;
        row.last_played = event.ended_at.max(row.last_played);
        if !path.is_empty() {
            row.path = path.clone();
        }
        if !title.is_empty() {
            row.title = title.clone();
        }
        if !artist.is_empty() {
            row.artist = artist.clone();
        }
    } else {
        snapshot.stats.push(ListenStatRow {
            identity_key: event.identity_key.clone(),
            path,
            title,
            artist,
            play_count: 1,
            listen_time_sec: listened,
            last_played: event.ended_at,
        });
    }

    snapshot.stats.sort_by(|a, b| b.last_played.cmp(&a.last_played));
    if snapshot.stats.len() > SNAPSHOT_STATS_CAP {
        snapshot.stats.truncate(SNAPSHOT_STATS_CAP);
    }

    rebuild_history_from_stats(&mut snapshot);
    write_snapshot_file(dir, &snapshot)
}

pub(super) fn close_orphan_active_if_any(dir: &Path) -> Result<(), String> {
    if let Some(active) = read_active(dir)? {
        let never_accumulated =
            active.listened_sec <= 0.0 && active.last_tick_at <= active.started_at;
        if never_accumulated {
            return clear_active(dir);
        }
        let ended_at = active.last_tick_at.max(active.started_at);
        let _ = close_active_session(dir, active, EndReason::AbandonedPaused, ended_at)?;
    }
    Ok(())
}
