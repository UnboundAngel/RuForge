use std::collections::HashSet;
use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicI64, Ordering};

use chrono::Utc;

use crate::commands::music_playlists::write_atomic;

use super::session::validate_closed_event;
use super::store::{
    ensure_data_dir, events_path, read_legacy_stats, read_rollup, write_rollup,
    write_snapshot_file,
};
use super::{
    EventOrder, ListenSnapshot, ListenStatRow, PlayHistoryRow, RollupBucket, RollupFile,
    TrackPlayedEvent, RAW_RETENTION_MAX, RAW_RETENTION_MS, SCHEMA_V, SNAPSHOT_HISTORY_CAP,
    SNAPSHOT_STATS_CAP,
};

/// Retention is measured in months, so pruning hourly during playback loses nothing and
/// spares a full parse of the event log on every track start and end.
const PLAYBACK_PRUNE_INTERVAL_MS: i64 = 60 * 60 * 1000;
static LAST_PRUNE_MS: AtomicI64 = AtomicI64::new(0);

pub(super) fn rebuild_history_from_stats(snapshot: &mut ListenSnapshot) {
    let mut history: Vec<PlayHistoryRow> = snapshot
        .stats
        .iter()
        .map(|s| PlayHistoryRow {
            path: s.path.clone(),
            identity_key: s.identity_key.clone(),
            title: s.title.clone(),
            artist: s.artist.clone(),
            played_at: s.last_played,
            play_count: s.play_count,
        })
        .collect();
    history.sort_by(|a, b| b.played_at.cmp(&a.played_at));
    if history.len() > SNAPSHOT_HISTORY_CAP {
        history.truncate(SNAPSHOT_HISTORY_CAP);
    }
    snapshot.history = history;
}

pub(super) fn parse_events_jsonl(dir: &Path) -> Result<Vec<TrackPlayedEvent>, String> {
    let path = events_path(dir);
    if !path.is_file() {
        return Ok(vec![]);
    }
    let raw = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();
    for (i, line) in raw.lines().enumerate() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        match serde_json::from_str::<TrackPlayedEvent>(trimmed) {
            Ok(ev) if validate_closed_event(&ev) => {
                if seen.insert(ev.id.clone()) {
                    out.push(ev);
                } else {
                    log::warn!("listen log: dropped duplicate event at line {}", i + 1);
                }
            }
            Ok(_) => {
                log::warn!("listen log: dropped malformed event at line {}", i + 1);
            }
            Err(e) => {
                log::warn!("listen log: skipped unparseable line {}: {e}", i + 1);
            }
        }
    }
    Ok(out)
}

fn merge_rollup_into_stats(stats: &mut Vec<ListenStatRow>, rollup: &RollupFile) {
    for bucket in &rollup.buckets {
        if let Some(row) = stats
            .iter_mut()
            .find(|r| r.identity_key == bucket.identity_key)
        {
            row.play_count = row.play_count.saturating_add(bucket.play_count);
            row.listen_time_sec += bucket.listen_sec.max(0.0);
        } else {
            stats.push(ListenStatRow {
                identity_key: bucket.identity_key.clone(),
                path: String::new(),
                title: String::new(),
                artist: String::new(),
                play_count: bucket.play_count,
                listen_time_sec: bucket.listen_sec.max(0.0),
                last_played: 0,
            });
        }
    }
}

pub(super) fn rebuild_snapshot_from_sources(dir: &Path) -> Result<ListenSnapshot, String> {
    let events = parse_events_jsonl(dir)?;
    let rollup = read_rollup(dir).unwrap_or_else(|e| {
        log::warn!("listen log: rebuilding without rollup: {e}");
        RollupFile::default()
    });

    let mut by_key: std::collections::HashMap<String, ListenStatRow> = read_legacy_stats(dir)
        .into_iter()
        .map(|row| (row.identity_key.clone(), row))
        .collect();

    for event in events {
        if rollup.already_rolled(&event) {
            continue;
        }
        let path = event.path.unwrap_or_default();
        let title = event.title.unwrap_or_default();
        let artist = event.artist.unwrap_or_default();
        let listened = event.listened_sec.unwrap_or(0.0).max(0.0);

        by_key
            .entry(event.identity_key.clone())
            .and_modify(|row| {
                row.play_count = row.play_count.saturating_add(1);
                row.listen_time_sec += listened;
                row.last_played = row.last_played.max(event.ended_at);
                if !path.is_empty() {
                    row.path = path.clone();
                }
                if !title.is_empty() {
                    row.title = title.clone();
                }
                if !artist.is_empty() {
                    row.artist = artist.clone();
                }
            })
            .or_insert(ListenStatRow {
                identity_key: event.identity_key,
                path,
                title,
                artist,
                play_count: 1,
                listen_time_sec: listened,
                last_played: event.ended_at,
            });
    }

    let mut stats: Vec<ListenStatRow> = by_key.into_values().collect();
    merge_rollup_into_stats(&mut stats, &rollup);

    stats.sort_by(|a, b| b.last_played.cmp(&a.last_played));
    if stats.len() > SNAPSHOT_STATS_CAP {
        stats.truncate(SNAPSHOT_STATS_CAP);
    }

    let mut snapshot = ListenSnapshot {
        v: SCHEMA_V,
        stats,
        history: vec![],
    };
    rebuild_history_from_stats(&mut snapshot);
    write_snapshot_file(dir, &snapshot)?;
    Ok(snapshot)
}

pub(super) fn count_event_lines(dir: &Path) -> Result<usize, String> {
    let path = events_path(dir);
    if !path.is_file() {
        return Ok(0);
    }
    let raw = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    Ok(raw.lines().filter(|l| !l.trim().is_empty()).count())
}

pub(super) fn prune_old_events(dir: &Path) -> Result<(), String> {
    let events = parse_events_jsonl(dir)?;
    if events.is_empty() {
        return Ok(());
    }

    let now = Utc::now().timestamp_millis();
    let cutoff = now - RAW_RETENTION_MS;
    let mut rollup = read_rollup(dir)?;

    // Rolled events are always the oldest by (started_at, id), so one watermark marks them all.
    let (_, mut live): (Vec<TrackPlayedEvent>, Vec<TrackPlayedEvent>) =
        events.into_iter().partition(|e| rollup.already_rolled(e));
    live.sort_by_key(EventOrder::of);
    let mut split = live.partition_point(|e| e.started_at < cutoff);
    split = split.max(live.len().saturating_sub(RAW_RETENTION_MAX));
    let keep = live.split_off(split);
    let to_roll = live;

    if let Some(last) = to_roll.last() {
        rollup.v = SCHEMA_V;
        rollup.rolled_through = Some(EventOrder::of(last));
        for event in to_roll {
            let date = chrono::DateTime::from_timestamp_millis(event.started_at)
                .map(|dt| dt.format("%Y-%m-%d").to_string())
                .unwrap_or_else(|| "unknown".to_string());
            let listened = event.listened_sec.unwrap_or(0.0).max(0.0);
            if let Some(bucket) = rollup
                .buckets
                .iter_mut()
                .find(|b| b.date == date && b.identity_key == event.identity_key)
            {
                bucket.listen_sec += listened;
                bucket.play_count = bucket.play_count.saturating_add(1);
            } else {
                rollup.buckets.push(RollupBucket {
                    date,
                    identity_key: event.identity_key,
                    listen_sec: listened,
                    play_count: 1,
                });
            }
        }
        write_rollup(dir, &rollup)?;
    }

    if keep.len() != count_event_lines(dir)? {
        ensure_data_dir(dir)?;
        let mut rebuilt = String::new();
        for event in &keep {
            let line = serde_json::to_string(event).map_err(|e| e.to_string())?;
            rebuilt.push_str(&line);
            rebuilt.push('\n');
        }
        write_atomic(&events_path(dir), &rebuilt)?;
        rebuild_snapshot_from_sources(dir)?;
    }

    Ok(())
}

pub(super) fn prune_now(dir: &Path) -> Result<(), String> {
    prune_old_events(dir)?;
    LAST_PRUNE_MS.store(Utc::now().timestamp_millis(), Ordering::Relaxed);
    Ok(())
}

/// Never fails the caller: a damaged rollup must not stop new listens from being logged.
pub(super) fn prune_if_needed(dir: &Path) {
    let now = Utc::now().timestamp_millis();
    if now - LAST_PRUNE_MS.load(Ordering::Relaxed) < PLAYBACK_PRUNE_INTERVAL_MS {
        return;
    }
    if let Err(e) = prune_now(dir) {
        LAST_PRUNE_MS.store(now, Ordering::Relaxed);
        log::warn!("listen log: prune skipped: {e}");
    }
}
