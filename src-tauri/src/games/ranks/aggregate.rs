//! Pure folding of rollup days into rank inputs, kept apart from Tauri so it reads on its own.

use std::collections::{BTreeMap, BTreeSet};

use serde::Serialize;

use crate::commands::activity_stats::NamedCount;

/// A video counts as watched once this much wall time went into it, so a misclick does not.
const WATCHED_MIN_SEC: f64 = 30.0;

/// The slice of a rollup day the ranks read. Borrowed so the cache is not cloned.
pub(crate) struct DayView<'a> {
    pub first_ts: i64,
    pub games: &'a BTreeMap<String, NamedCount>,
    pub items_watch: &'a BTreeMap<String, NamedCount>,
}

#[derive(Debug, Clone, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct GameRankRow {
    pub game_id: String,
    pub play_sec: f64,
    pub sessions: u64,
    pub days_played: u64,
    pub first_played: Option<i64>,
    pub last_played: Option<i64>,
    pub watch_sec: f64,
    pub videos_watched: u64,
}

#[derive(Debug, Clone, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RankStats {
    pub games: Vec<GameRankRow>,
    /// Games with any recorded play time.
    pub games_played: u64,
    pub play_sec: f64,
    pub watch_sec: f64,
    pub videos_watched: u64,
    /// Earliest recorded activity, the start of account age.
    pub first_seen: Option<i64>,
}

pub(crate) fn rank_stats<'a>(
    days: impl Iterator<Item = DayView<'a>>,
    game_items: &BTreeMap<String, Vec<String>>,
) -> RankStats {
    let mut rows: BTreeMap<String, GameRankRow> = BTreeMap::new();
    let mut item_sec: BTreeMap<&str, f64> = BTreeMap::new();
    let wanted: BTreeSet<&str> = game_items.values().flatten().map(String::as_str).collect();
    let mut first_seen: Option<i64> = None;

    for day in days {
        if day.first_ts > 0 {
            first_seen = Some(first_seen.map_or(day.first_ts, |f| f.min(day.first_ts)));
        }
        for (id, c) in day.games {
            if c.seconds <= 0.0 {
                continue;
            }
            let row = rows.entry(id.clone()).or_insert_with(|| GameRankRow { game_id: id.clone(), ..Default::default() });
            row.play_sec += c.seconds;
            row.sessions += c.count;
            row.days_played += 1;
            if c.first_ts > 0 {
                row.first_played = Some(row.first_played.map_or(c.first_ts, |f| f.min(c.first_ts)));
            }
            if c.last_ts > 0 {
                row.last_played = Some(row.last_played.map_or(c.last_ts, |l| l.max(c.last_ts)));
            }
        }
        for (id, c) in day.items_watch {
            if let Some(key) = wanted.get(id.as_str()) {
                *item_sec.entry(key).or_default() += c.seconds.max(0.0);
            }
        }
    }

    let mut all_watched: BTreeSet<&str> = BTreeSet::new();
    let mut watch_sec = 0.0;
    for (game_id, items) in game_items {
        let unique: BTreeSet<&str> = items.iter().map(String::as_str).collect();
        let mut sec = 0.0;
        let mut watched = 0u64;
        for id in unique {
            let s = item_sec.get(id).copied().unwrap_or(0.0);
            sec += s;
            if s >= WATCHED_MIN_SEC {
                watched += 1;
                if all_watched.insert(id) {
                    watch_sec += s;
                }
            }
        }
        if sec <= 0.0 {
            continue;
        }
        let row = rows
            .entry(game_id.clone())
            .or_insert_with(|| GameRankRow { game_id: game_id.clone(), ..Default::default() });
        row.watch_sec = sec;
        row.videos_watched = watched;
    }

    let games_played = rows.values().filter(|r| r.play_sec > 0.0).count() as u64;
    let play_sec = rows.values().map(|r| r.play_sec).sum();
    RankStats {
        games: rows.into_values().collect(),
        games_played,
        play_sec,
        watch_sec,
        videos_watched: all_watched.len() as u64,
        first_seen,
    }
}
