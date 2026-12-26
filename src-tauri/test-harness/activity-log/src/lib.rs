pub mod commands {
    #[path = "../../../../src/commands/activity_log/mod.rs"]
    pub mod activity_log;
    #[path = "../../../../src/commands/activity_stats/mod.rs"]
    pub mod activity_stats;
    #[path = "../../../../src/commands/music_playlists.rs"]
    pub mod music_playlists;
}

pub mod games {
    pub mod ranks {
        #[path = "../../../../../src/games/ranks/aggregate.rs"]
        pub mod aggregate;
    }
}

#[cfg(test)]
mod rank_stats {
    use crate::commands::activity_stats::NamedCount;
    use crate::games::ranks::aggregate::{rank_stats, DayView, SteamPlay};
    use std::collections::BTreeMap;

    fn sec(s: f64) -> NamedCount {
        NamedCount { count: 1, seconds: s, ..Default::default() }
    }

    #[test]
    fn steam_playtime_takes_the_larger_total_never_the_sum() {
        let games = BTreeMap::from([("a".to_string(), sec(7200.0)), ("b".to_string(), sec(600.0)), ("c".to_string(), sec(60.0))]);
        let watch = BTreeMap::new();
        let day = DayView { first_ts: 1, watch_sec: 0.0, games: &games, items_watch: &watch };
        let steam = BTreeMap::from([
            ("a".to_string(), SteamPlay { play_sec: 3600.0, last_played: 5 }),
            ("b".to_string(), SteamPlay { play_sec: 36000.0, last_played: 0 }),
            ("d".to_string(), SteamPlay { play_sec: 120.0, last_played: 9 }),
            ("e".to_string(), SteamPlay { play_sec: 0.0, last_played: 9 }),
        ]);
        let out = rank_stats(std::iter::once(day), &BTreeMap::new(), &steam);
        let play = |id: &str| out.games.iter().find(|r| r.game_id == id).map(|r| (r.play_sec, r.last_played));
        assert_eq!(play("a"), Some((7200.0, Some(5))));
        assert_eq!(play("b"), Some((36000.0, None)));
        assert_eq!(play("c"), Some((60.0, None)));
        assert_eq!(play("d"), Some((120.0, Some(9))));
        assert_eq!(play("e"), None);
        assert_eq!(out.games_played, 4);
        assert_eq!(out.play_sec, 7200.0 + 36000.0 + 60.0 + 120.0);
        assert!(out.steam_play);
        let none = rank_stats(std::iter::empty(), &BTreeMap::new(), &BTreeMap::new());
        assert!(!none.steam_play);
    }

    #[test]
    fn watch_time_counts_every_video_not_only_game_tagged_ones() {
        let games = BTreeMap::from([("mc".to_string(), sec(600.0))]);
        let watch = BTreeMap::from([("tagged".to_string(), sec(120.0)), ("other".to_string(), sec(3480.0))]);
        let day = DayView { first_ts: 1, watch_sec: 3600.0, games: &games, items_watch: &watch };
        let items = BTreeMap::from([("mc".to_string(), vec!["tagged".to_string()])]);
        let out = rank_stats(std::iter::once(day), &items, &BTreeMap::new());
        assert_eq!(out.watch_sec, 3600.0);
        assert_eq!(out.games_played, 1);
        let mc = out.games.iter().find(|r| r.game_id == "mc").unwrap();
        assert_eq!((mc.watch_sec, mc.videos_watched), (120.0, 1));
    }
}

/// Stand-in for `library::path_access` so `music_playlists` compiles in the harness.
pub mod library {
    pub mod path_access {
        pub fn allow_path(
            _app: &tauri::AppHandle,
            raw: &str,
        ) -> Result<std::path::PathBuf, String> {
            Ok(std::path::PathBuf::from(raw))
        }
    }
}

#[cfg(test)]
mod real_data_smoke {
    use crate::commands::activity_stats::{
        compute_bests_for_paths, compute_streaks_for_paths, compute_summary_for_paths,
        seed_milestones_for_paths, StatsRange,
    };
    use std::path::PathBuf;

    fn paths() -> Option<(PathBuf, PathBuf)> {
        let appdata = std::env::var_os("APPDATA")?;
        let app_data = PathBuf::from(appdata).join("com.attic.ruforge");
        let dir = app_data.join("activity");
        if !dir.is_dir() {
            return None;
        }
        Some((dir, app_data))
    }

    /// Dev-only: print Angel's live summary once. Not part of CI.
    #[test]
    #[ignore]
    fn print_angel_stats() {
        let Some((dir, app_data)) = paths() else {
            eprintln!("no activity dir");
            return;
        };
        let summary = compute_summary_for_paths(&dir, &app_data, &StatsRange::Named("all".into())).unwrap();
        let streaks = compute_streaks_for_paths(&dir, &app_data).unwrap();
        let bests = compute_bests_for_paths(&dir, &app_data).unwrap();
        let seeded = seed_milestones_for_paths(&dir, &app_data).unwrap();
        println!("SUMMARY={}", serde_json::to_string_pretty(&summary).unwrap());
        println!("STREAKS={}", serde_json::to_string_pretty(&streaks).unwrap());
        println!("BESTS={}", serde_json::to_string_pretty(&bests).unwrap());
        println!("MILESTONES_CROSSED={}", seeded);
        let milestones = std::fs::read_to_string(dir.join("milestones.json")).unwrap_or_default();
        println!("MILESTONES_FILE={}", milestones);
    }
}
