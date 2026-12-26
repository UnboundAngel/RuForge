//! Rank stats for the Games tab: play time per game and game videos watched, read from the
//! activity rollups plus Steam's own playtime. Nothing new is recorded here; `game_session` and
//! `watch_session` rows already carry everything else the ladders need.

mod aggregate;
mod steam_playtime;

use std::collections::BTreeMap;

use serde::Deserialize;
use tauri::{AppHandle, Webview};

use crate::commands::activity_stats::{activity_dir, app_data_dir, ensure_rollups, reject_remote, run_blocking};

pub use aggregate::RankStats;

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RankQuery {
    /// Library item ids (`MediaFile.sourceId`) tagged with each game, keyed by game id.
    #[serde(default)]
    pub game_items: BTreeMap<String, Vec<String>>,
    /// Steam app id per game id, for games Steam tracks.
    #[serde(default)]
    pub steam_apps: BTreeMap<String, u32>,
}

fn steam_play(steam_apps: &BTreeMap<String, u32>) -> BTreeMap<String, aggregate::SteamPlay> {
    if steam_apps.is_empty() {
        return BTreeMap::new();
    }
    let playtimes = steam_playtime::steam_playtimes();
    steam_apps
        .iter()
        .filter_map(|(game, app)| {
            let p = playtimes.get(app)?;
            Some((game.clone(), aggregate::SteamPlay { play_sec: p.minutes as f64 * 60.0, last_played: p.last_played.saturating_mul(1000) }))
        })
        .collect()
}

#[tauri::command]
pub async fn games_rank_stats(app: AppHandle, webview: Webview, query: RankQuery) -> Result<RankStats, String> {
    reject_remote(&webview)?;
    run_blocking(move || {
        let rollups = ensure_rollups(&activity_dir(&app)?, &app_data_dir(&app)?)?;
        let days = rollups.days.values().map(|day| aggregate::DayView {
            first_ts: day.first_ts,
            watch_sec: day.watch_sec,
            games: &day.games,
            items_watch: &day.items_watch,
        });
        Ok(aggregate::rank_stats(days, &query.game_items, &steam_play(&query.steam_apps)))
    })
    .await
}
