//! Year-scoped stats helpers for the scheduled recap feature (private module).

mod save_card;

use chrono::{Local, TimeZone};
use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use crate::commands::activity_stats::{
    activity_dir, app_data_dir, ensure_rollups, longest_binge, LongestBinge,
};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct FirstSong {
    key: String,
    label: String,
    ts: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct YearFacts {
    first_song: Option<FirstSong>,
    longest_game_sec: f64,
    first_game_date: Option<String>,
    binge: Option<LongestBinge>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct YearFactsArgs {
    year: i32,
}

fn year_facts(app: &AppHandle, year: i32) -> Result<YearFacts, String> {
    let dir = activity_dir(app)?;
    let app_data = app_data_dir(app)?;
    let rollups = ensure_rollups(&dir, &app_data)?;
    let prefix = format!("{year:04}-");

    let mut first: Option<(i64, &String)> = None;
    let mut longest_game_sec = 0.0f64;
    let mut first_game_date = None;

    for (date, day) in &rollups.days {
        if !date.starts_with(&prefix) {
            continue;
        }
        for (key, track) in &day.tracks {
            if track.count == 0 || track.first_ts <= 0 {
                continue;
            }
            if first.is_none_or(|(ts, _)| track.first_ts < ts) {
                first = Some((track.first_ts, key));
            }
        }
        for game in day.games.values() {
            longest_game_sec = longest_game_sec.max(game.seconds);
            first_game_date.get_or_insert_with(|| date.clone());
        }
    }

    let new_year = |y| {
        Local
            .with_ymd_and_hms(y, 1, 1, 0, 0, 0)
            .earliest()
            .map(|t| t.timestamp_millis())
            .ok_or("invalid year")
    };
    let binge = longest_binge(&dir, Some((new_year(year)?, new_year(year + 1)? - 1)));

    Ok(YearFacts {
        first_song: first.map(|(ts, key)| FirstSong {
            key: key.clone(),
            label: rollups.names.get(key).unwrap_or(key).clone(),
            ts,
        }),
        longest_game_sec,
        first_game_date,
        binge,
    })
}

pub async fn dispatch(
    app: &AppHandle,
    method: &str,
    args: serde_json::Value,
) -> Result<serde_json::Value, String> {
    match method {
        "year_facts" => {
            let parsed: YearFactsArgs = serde_json::from_value(args).map_err(|e| e.to_string())?;
            let out = year_facts(app, parsed.year)?;
            serde_json::to_value(out).map_err(|e| e.to_string())
        }
        "save_summary_png" => {
            let parsed: save_card::SaveCardArgs = serde_json::from_value(args).map_err(|e| e.to_string())?;
            let out = save_card::save_summary_png(app, parsed).await?;
            serde_json::to_value(out).map_err(|e| e.to_string())
        }
        "audible" => {
            #[cfg(any(windows, target_os = "linux"))]
            let audible = crate::media_controls::any_audible();
            #[cfg(not(any(windows, target_os = "linux")))]
            let audible = false;
            Ok(audible.into())
        }
        _ => Err(format!("unknown method: {method}")),
    }
}
