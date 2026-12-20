//! Everything `run` does once the app exists: state, background workers, tray and startup
//! housekeeping.

use tauri::{Listener, Manager};

use crate::commands::dev_captures::DevCaptureMainWindow;
use crate::commands::island_overlay::note_main_window_monitor;
use crate::commands::removable_drives::spawn_removable_drives_watcher;
use crate::commands::ytdlp_update::warm_ytdlp_release_cache_spawn;
use crate::download_job_manager::DownloadJobManager;
use crate::focus_protocol::TRAY_SHOW_MAIN_EVENT;
use crate::library::LibraryState;
use crate::tray::setup_tray;

pub(crate) fn setup(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    #[cfg(target_os = "linux")]
    crate::focus_protocol::release_debug_handler(app);
    if crate::dev_server_guard::dev_server_missing(app) {
        return Ok(());
    }
    let setup_started = std::time::Instant::now();
    let handle = app.handle().clone();
    handle
        .state::<crate::discord_rpc::DiscordRpcState>()
        .attach(handle.clone());
    crate::ytdlp_binary::start_userdata_ytdlp_reconcile(&handle);
    #[cfg(target_os = "linux")]
    crate::media_server::start(&handle);

    // Rust is the sole authority for library config + index. Seed/load
    // persisted config now, before any command can race the first
    // `get_library_snapshot` / companion start call.
    let library_config = crate::library::config::load_or_init(&handle)
        .map_err(|e| format!("failed to load library config: {e}"))?;
    crate::library::config::allow_in_asset_scope(&handle, &library_config);
    let library_state = LibraryState::new(library_config);
    if let Ok(cache_dir) = handle.path().app_cache_dir() {
        library_state.preload_caches(&cache_dir);
    }
    app.manage(library_state);
    app.state::<LibraryState>().spawn_priority_phase(&handle);

    let job_manager_for_engine = app.state::<DownloadJobManager>().inner().clone();
    let active_probe = std::sync::Arc::new(move || {
        job_manager_for_engine
            .has_active_downloads()
            .unwrap_or(false)
    });
    app.manage(crate::media_engine_adapter::MediaEngineState::new(
        handle.clone(),
        1,
        active_probe,
    ));

    crate::companion::register_progress_query_listener(&handle);

    warm_ytdlp_release_cache_spawn(handle.clone());
    crate::scheduled_gate::spawn_refresh(&handle);
    crate::announcements::spawn_refresh(&handle);
    crate::cover_thumbs::spawn_prune(&handle);

    spawn_removable_drives_watcher(app.handle());
    app.manage(crate::commands::watchlist::WatchlistState::load(app.handle()));
    crate::commands::watchlist::poller::spawn_watchlist_poller(app.handle());
    app.manage(crate::commands::playlist_watch::PlaylistWatchState::load(app.handle()));
    crate::commands::playlist_watch::poller::spawn_playlist_poller(app.handle());

    // A second tray icon would be the one visible trace of the hidden agent copy.
    if !crate::agent_profile::active() {
        setup_tray(app)?;
    }
    crate::agent_profile::park(app);
    #[cfg(target_os = "linux")]
    crate::tray_host::watch_for_host_loss(app.handle().clone());

    crate::focus_protocol::setup_focus_protocol(app)?;
    crate::playlist_import_cli::accept_from_args(app.handle(), std::env::args());

    crate::app_icon::apply_brand_icons(app.handle(), crate::app_icon::os_theme(app.handle()));

    // Disk-heavy (log scans, rollup rebuild, milestone eval) and would freeze the
    // undecorated window's drag if run here. Every reader takes the same log mutexes
    // or rebuilds rollups idempotently, so results match whether this has finished or not.
    {
        let handle = app.handle().clone();
        tauri::async_runtime::spawn_blocking(move || {
            let t = std::time::Instant::now();
            if let Err(e) =
                crate::commands::music_listen_log::music_listen_startup_housekeeping(&handle)
            {
                crate::rf_log!(
                    "core.startup",
                    log::Level::Warn,
                    "listen log startup housekeeping failed: {e}"
                );
            }
            let listen_ms = t.elapsed().as_millis();
            if let Err(e) =
                crate::commands::activity_log::activity_startup_housekeeping(&handle)
            {
                crate::rf_log!(
                    "core.startup",
                    log::Level::Warn,
                    "activity log startup housekeeping failed: {e}"
                );
            }
            crate::rf_log!(
                "core.startup",
                log::Level::Info,
                "background housekeeping done: listen {listen_ms}ms, total {}ms",
                t.elapsed().as_millis()
            );
        });
    }

    {
        let handle = app.handle().clone();
        tauri::async_runtime::spawn(async move {
            spawn_activity_library_backfill(handle).await;
        });
    }

    #[cfg(windows)]
    {
        let display_name = app
            .config()
            .product_name
            .clone()
            .unwrap_or_else(|| "RuForge".to_string());
        let icon_path = std::env::current_exe().unwrap_or_default();
        crate::windows_audio_brand::spawn_mixer_branding_thread(display_name, icon_path);
    }

    if let Some(main) = app.get_webview_window("main") {
        app.manage(DevCaptureMainWindow(main.clone()));
        note_main_window_monitor(app.handle());
        let _ = main.listen(TRAY_SHOW_MAIN_EVENT, |_event| {
            crate::rf_log!(
                "core.tray",
                log::Level::Info,
                "main webview received `{TRAY_SHOW_MAIN_EVENT}` (routing OK)"
            );
        });
    } else {
        crate::rf_log!(
            "core.tray",
            log::Level::Warn,
            "setup could not resolve main webview — tray emit will miss"
        );
    }

    #[cfg(windows)]
    crate::taskbar_thumbbar::attach_to_main(app);

    #[cfg(target_os = "linux")]
    crate::linux_launcher::init(app.handle());

    crate::rf_log!(
        "core.startup",
        log::Level::Info,
        "setup closure blocked main thread for {}ms",
        setup_started.elapsed().as_millis()
    );
    Ok(())
}

async fn spawn_activity_library_backfill(app: tauri::AppHandle) {
    use crate::commands::activity_log::run_library_backfill;
    use crate::commands::gallery::GalleryEntry;
    use crate::library::LibraryState;
    use tauri::Manager;

    let Some(state) = app.try_state::<LibraryState>() else {
        return;
    };
    // Cached rows can be stale; the activity log must be backfilled from a real walk.
    if let Err(e) = state.wait_desktop_fresh(&app).await {
        crate::rf_log!(
            "core.startup",
            log::Level::Warn,
            "activity backfill: library snapshot failed: {e}"
        );
        return;
    }
    let (_version, _ready, entries) = state.desktop_snapshot().await;
    let mut files = Vec::new();
    for entry in entries {
        match entry {
            GalleryEntry::Media { file } => {
                files.push((
                    file.path.clone(),
                    file.size,
                    file.duration,
                    file.created,
                    Some(file.name.clone()),
                    file.source_id.clone().or_else(|| {
                        file.source_url.as_ref().and_then(|u| {
                            // Keep only a bare id when the URL is a typical watch link; never guess.
                            let id = u.split("v=").nth(1)?.split('&').next()?;
                            if id.is_empty() {
                                None
                            } else {
                                Some(id.to_string())
                            }
                        })
                    }),
                    file.youtube.as_ref().and_then(|y| y.channel_id.clone()),
                    file.youtube.as_ref().and_then(|y| y.channel.clone()),
                ));
            }
            GalleryEntry::Playlist { playlist } => {
                for file in playlist.items {
                    files.push((
                        file.path.clone(),
                        file.size,
                        file.duration,
                        file.created,
                        Some(file.name.clone()),
                        file.source_id.clone(),
                        file.youtube.as_ref().and_then(|y| y.channel_id.clone()),
                        file.youtube.as_ref().and_then(|y| y.channel.clone()),
                    ));
                }
            }
        }
    }
    let report = run_library_backfill(&app, &files);
    if report.skipped_reason.is_none() {
        crate::rf_log!(
            "core.startup",
            log::Level::Info,
            "activity backfill: download_finished={} library_snapshot={}",
            report.download_finished,
            report.library_snapshot
        );
    }
}
