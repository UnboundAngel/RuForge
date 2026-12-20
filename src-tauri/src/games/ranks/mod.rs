//! Rank stats for the Games tab: play time per game and game videos watched, read from the
//! activity rollups. Nothing new is recorded here; `game_session` and `watch_session` rows
//! already carry everything the ladders need.

mod aggregate;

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
}

#[tauri::command]
pub async fn games_rank_stats(app: AppHandle, webview: Webview, query: RankQuery) -> Result<RankStats, String> {
    reject_remote(&webview)?;
    run_blocking(move || {
        let rollups = ensure_rollups(&activity_dir(&app)?, &app_data_dir(&app)?)?;
        let days = rollups.days.values().map(|day| aggregate::DayView {
            first_ts: day.first_ts,
            games: &day.games,
            items_watch: &day.items_watch,
        });
        Ok(aggregate::rank_stats(days, &query.game_items))
    })
    .await
}
