//! The music listen log (`music-listen-events.jsonl`): line parsing and how a play lands on a day.

use std::collections::BTreeMap;
use std::fs;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

use serde::Deserialize;

use super::{note_name, touch_ts, DayAgg};

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ListenLine {
    #[serde(rename = "type")]
    event_type: Option<String>,
    pub started_at: Option<i64>,
    ended_at: Option<i64>,
    listened_sec: Option<f64>,
    pub identity_key: Option<String>,
    pub title: Option<String>,
    pub artist: Option<String>,
    #[serde(default)]
    pub path: Option<String>,
}

pub(crate) fn listen_sec_of(line: &ListenLine) -> f64 {
    if let Some(s) = line.listened_sec {
        return s.max(0.0);
    }
    match (line.started_at, line.ended_at) {
        (Some(a), Some(b)) if b > a => (b - a) as f64 / 1000.0,
        _ => 0.0,
    }
}

fn parse_listen_line(t: &str) -> Option<ListenLine> {
    let row: ListenLine = serde_json::from_str(t).ok()?;
    if row.event_type.as_deref().unwrap_or("track_played") != "track_played" {
        return None;
    }
    Some(row)
}

pub(crate) fn parse_listen_lines(path: &Path) -> Vec<ListenLine> {
    let Ok(raw) = fs::read_to_string(path) else {
        return Vec::new();
    };
    raw.lines()
        .filter_map(|line| {
            let t = line.trim();
            if t.is_empty() {
                None
            } else {
                parse_listen_line(t)
            }
        })
        .collect()
}

pub(super) fn parse_listen_from_offset(path: &Path, offset: u64) -> Vec<ListenLine> {
    let Ok(mut f) = fs::File::open(path) else {
        return Vec::new();
    };
    if f.seek(SeekFrom::Start(offset)).is_err() {
        return Vec::new();
    }
    let mut raw = String::new();
    if f.read_to_string(&mut raw).is_err() {
        return Vec::new();
    }
    // Mid-line start: drop a partial first line when offset was not on a boundary.
    let body = if offset > 0 && !raw.is_empty() && !raw.starts_with('\n') {
        raw.split_once('\n').map(|(_, rest)| rest).unwrap_or("")
    } else {
        raw.trim_start_matches('\n')
    };
    body.lines()
        .filter_map(|line| {
            let t = line.trim();
            if t.is_empty() {
                None
            } else {
                parse_listen_line(t)
            }
        })
        .collect()
}

pub(super) fn apply_listen_to_day(
    day: &mut DayAgg,
    names: &mut BTreeMap<String, String>,
    line: &ListenLine,
    started: i64,
    sec: f64,
) {
    day.listen_sec += sec;
    day.active = true;
    day.live_active = true;
    touch_ts(day, started);
    let track_key = line
        .identity_key
        .clone()
        .or_else(|| line.path.clone())
        .unwrap_or_else(|| "unknown".into());
    let track_label = line.title.clone().unwrap_or_else(|| track_key.clone());
    note_name(names, &track_key, &track_label);
    day.tracks
        .entry(track_key)
        .or_default()
        .bump(1, 0, sec, started);
    let artist = line.artist.clone().unwrap_or_else(|| "unknown".into());
    note_name(names, &artist, &artist);
    day.artists
        .entry(artist)
        .or_default()
        .bump(1, 0, sec, started);
}
