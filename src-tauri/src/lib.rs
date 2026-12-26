mod agent_profile;
mod app_icon;
mod app_setup;
mod app_window;
mod app_state;
mod asset_protocol;
pub mod commands;
pub mod companion;
mod cover_bars;
mod cover_thumbs;
pub mod debug_log;
mod deno_binary;
mod dev_gate;
mod dir_walk;
mod dev_server_guard;
pub mod discord_rpc;
mod media_engine_adapter;
mod media_server;
mod media_engine_spawn;
#[cfg(test)]
mod capability_audit;
mod download_artifacts;
mod download_job_manager;
mod exec_retry;
mod focus_protocol;
#[cfg(ruforge_games)]
mod games;
mod hardware_acceleration;
#[cfg(target_os = "linux")]
mod linux_env;
#[cfg(target_os = "linux")]
mod linux_launcher;
#[cfg(target_os = "linux")]
mod linux_signals;
mod island_support;
mod window_classname;
pub mod library;
mod media_bundle;
mod nav_guard;
mod no_console;
mod path_guard;
mod playlist_import_cli;
mod child_job;
#[cfg(target_os = "linux")]
mod process_group;
mod process_tree;
mod radial_nav_bridge;
mod announcements;
mod scheduled_gate;
mod snap_layout;
mod tray;
mod tray_host;
mod utils;
mod webview_memory;
mod webview_permissions;
mod file_drop;
mod webview_trust;
mod tools;
mod youtube_id;
mod ytdlp_binary;
mod ytdlp_rate_limit;
#[cfg(any(windows, target_os = "linux"))]
mod media_controls;
#[cfg(windows)]
mod taskbar_thumbbar;
#[cfg(windows)]
mod taskbar_thumbbar_icons;
#[cfg(windows)]
mod windows_audio_brand;
#[cfg(windows)]
mod windows_playback_qos;

use std::sync::Mutex;

use tauri::{Emitter, EventTarget, Manager};
use crate::app_state::AppConfig;
use crate::commands::deno_update::{download_deno, get_deno_status};
use crate::commands::media_engine_cmd::{
    media_engine_cancel_job, media_engine_get_job, media_engine_list_jobs,
    media_engine_runtime_status,
};
use crate::commands::dev_captures::{
    capture_main_window_dev, dev_capture_thumb, dev_captures_folder_path, list_dev_captures,
    read_dev_capture_marks, read_dev_capture_png, restore_dev_captures, revert_dev_capture,
    reveal_dev_capture, start_dev_capture_file_drag, trash_dev_captures, write_dev_capture_marks,
    write_dev_capture_png,
};
use crate::commands::downloader::{
    get_music_browse_info, get_playlist_items_page, get_playlist_row_sizes, get_video_info,
    pause_download_job, start_download_job, stop_all_active_download_jobs,
};
use crate::commands::explorer_embed::{
    embedded_explorer_webview_label, ensure_embedded_explorer_bounds, is_linux_host,
    set_embedded_explorer_visible,
};
use crate::commands::export::{cancel_export_bundle, export_media_bundle, ExportBundleState};
use crate::commands::ffprobe::probe_local_media_ffprobe;
use crate::commands::gallery::{
    regroup_playlist_downloads, scan_dir_for_neighbors,
};
use crate::commands::media::{
    delete_media, delete_media_batch, ensure_poster_if_missing, extract_frames,
    get_subtitle_tracks, list_scrub_sprite_paths, read_local_subtitle_vtt,
};
use crate::commands::migrate::migrate_library_layout;
use crate::commands::music_listen_log::{
    music_listen_accumulate, music_listen_begin, music_listen_clear, music_listen_end,
    music_listen_get_integrity, music_listen_get_snapshot, music_listen_import_legacy,
    music_listen_rebuild_snapshot, music_listen_transfer,
};
use crate::commands::activity_log::{
    activity_backfill_report, activity_bump_counters, activity_clear, activity_export,
    activity_query, activity_record, activity_watch_accumulate, activity_watch_begin,
    activity_watch_end, activity_watch_sponsor_skip, activity_watch_transfer,
};
use crate::commands::activity_stats::{
    stats_bests, stats_calendar, stats_clock, stats_grant_starter, stats_item, stats_milestones, stats_streaks,
    stats_summary, stats_take_milestone_notes, stats_top,
};
use crate::commands::lyrics::{backfill_lyrics, ensure_lyrics, lookup_lyrics, read_lyrics};
use crate::commands::musicmeta::{
    backfill_music_meta, ensure_artist_meta_sidecar, ensure_music_meta, get_artist_info,
    read_artist_meta_sidecar, read_music_meta,
};
use crate::commands::music_artist_about::music_artist_about;
use crate::commands::island_overlay::{
    app_is_foreground, hide_island_overlay, island_cursor_position, island_follow_active_monitor,
    island_overlay_ready,
    note_main_window_monitor, set_island_click_through, set_island_expanded, show_island_overlay,
    sync_island_overlay_bounds,
    MAIN_HIDDEN_EVENT,
};
use crate::commands::player::{
    eval_in_webview, get_embedded_explorer_webview_url, open_mini_player, open_music_mini_player,
};
use crate::commands::playlist_sidecar::{
    find_playlist_sidecar_by_list_url, kickoff_playlist_download_sidecar,
    read_playlist_download_sidecar, update_playlist_download_sidecar_metadata,
    update_playlist_download_sidecar_track,
};
use crate::commands::playlist_user_meta::{
    read_disk_playlist_user_meta, read_playlist_seen_file, write_disk_playlist_user_meta,
    write_playlist_seen_file, read_playlist_pending_joins, write_playlist_pending_joins,
};
use crate::commands::music_playlists::{
    playlist_paths_relocatable, read_music_playlists_file, read_playlist_text_file,
    write_music_playlists_file, write_playlist_text_file,
};
use crate::commands::settings_file::{read_settings_file, write_settings_file};
use crate::commands::library_tags::{
    library_info_descriptions, library_info_meta, read_library_tags_file, write_library_tags_file,
};
use crate::commands::music_preview::{
    local_media_youtube_extras, music_preview_local_hook, resolve_music_preview_stream,
};
use crate::commands::youtube_feed::{
    get_video_stats, get_youtube_feed_page, resolve_video_preview_stream,
};
use crate::commands::channel_avatar::get_channel_avatar;
use crate::commands::channel_profile::get_channel_profile;
use crate::commands::disk_space::get_disk_space;
use crate::commands::system_center::{
    system_center_drives, system_center_info, system_center_open_folder, system_center_restore_settings, system_center_settings_backups,
    system_center_storage, system_center_storage_cached,
};
use crate::commands::recently_deleted::{
    list_recently_deleted, remove_recently_deleted_entry, restore_recently_deleted,
};
use crate::commands::removable_drives::{
    export_dest_dir_available, get_removable_drives, RemovableDrivesState,
};
use crate::commands::settings::{
    clear_ruforge_cache, get_hardware_acceleration_browser_args,
    get_hardware_acceleration_pref, get_show_debugging_settings_pref, get_storage_stats,
    open_windows_sound_settings, set_hardware_acceleration_pref, set_show_debugging_settings_pref,
    update_tray_config,
};
use crate::commands::sponsorblock::ensure_sponsorblock_segments;
use crate::commands::system::{open_external_url, open_in_file_manager};
use crate::commands::ytdlp_update::{download_ytdlp_update, get_ytdlp_update_status};
use crate::debug_log::sync_debug_log_categories;
use crate::download_job_manager::DownloadJobManager;
use crate::hardware_acceleration::apply_hardware_acceleration_prefs_to_context;
use crate::library::commands::{
    get_library_priority, get_library_snapshot, library_get_config, library_priority_add,
    library_reindex, library_set_config,
};
use crate::tray::tray_front_debug;

#[cfg(ruforge_games)]
use crate::games::destroy_windows as destroy_games_windows;
#[cfg(not(ruforge_games))]
fn destroy_games_windows(_app: &tauri::AppHandle) {}

// `tauri::generate_handler!` cannot take a per-item cfg, so the core list lives in this one macro
// and `run` builds two cfg'd handlers from it: core only, or core plus the Games list from
// `games::with_commands!`. A Tauri plugin for Games was rejected: plugin commands are namespaced
// (`plugin:games|x`), which would change invoke names and split the ACL into a second permission set.
macro_rules! invoke_handler_with {
    ($($games:tt)*) => {
        tauri::generate_handler![
            crate::media_server::media_server_info,
            capture_main_window_dev,
            dev_captures_folder_path,
            list_dev_captures,
            read_dev_capture_png,
            write_dev_capture_png,
            dev_capture_thumb,
            read_dev_capture_marks,
            write_dev_capture_marks,
            revert_dev_capture,
            reveal_dev_capture,
            trash_dev_captures,
            restore_dev_captures,
            start_dev_capture_file_drag,
            crate::commands::agent_app::agent_app_status,
            crate::commands::agent_app::agent_app_run,
            crate::commands::dev_console::dev_console_write,
            crate::commands::video_drag_out::start_library_file_drag,
            crate::commands::video_drag_out::card_window::prepare_drag_card,
            crate::commands::video_drag_out::card_window::drag_card,
            crate::commands::video_drag_out::card_window::drag_card_painted,
            crate::commands::video_drag_out::card_window::warm_drag_card,
            sync_debug_log_categories,
            crate::commands::discord_invite::open_discord_invite,
            crate::commands::store_install::is_store_install,
            crate::commands::store_install::open_store_page,
            crate::commands::store_install::store_autostart,
            tray_front_debug,
            crate::tray_host::tray_host_available,
            crate::island_support::island_overlay_supported,
            crate::island_support::desktop_session_is_wayland,
            get_video_info,
            get_playlist_row_sizes,
            crate::commands::playlist_preview_stream::stream_playlist_preview,
            crate::commands::playlist_preview_stream::cancel_playlist_preview,
            get_music_browse_info,
            get_playlist_items_page,
            resolve_music_preview_stream,
            music_preview_local_hook,
            local_media_youtube_extras,
            get_youtube_feed_page,
            resolve_video_preview_stream,
            get_channel_avatar,
            get_channel_profile,
            get_video_stats,
            crate::commands::channel_videos::get_channel_videos,
            crate::commands::channel_videos::get_youtube_history,
            crate::commands::watchlist::get_watchlist,
            crate::commands::playlist_watch::playlist_watch_sync,
            crate::commands::watchlist::follow_channel,
            crate::commands::watchlist::unfollow_channel,
            crate::commands::watchlist::set_channel_auto_download,
            crate::commands::watchlist::mark_watchlist_seen,
            crate::commands::watchlist::mark_all_watchlist_seen,
            crate::commands::watchlist::mark_watchlist_auto_queued,
            crate::commands::watchlist::resolve_watchlist_channel,
            crate::commands::watchlist::set_watchlist_check_interval,
            crate::commands::watchlist::refresh_watchlist_now,
            crate::commands::watchlist::take_watchlist_events,
            crate::commands::private_mailbox::private_mailbox_put,
            crate::commands::private_mailbox::private_mailbox_get,
            crate::commands::private_mailbox::private_mailbox_push,
            crate::commands::private_mailbox::private_mailbox_take,
            crate::file_drop::commands::expand_drop,
            crate::playlist_import_cli::take_pending_playlist_import,
            start_download_job,
            pause_download_job,
            stop_all_active_download_jobs,
            media_engine_get_job,
            media_engine_cancel_job,
            media_engine_runtime_status,
            media_engine_list_jobs,
            scan_dir_for_neighbors,
            regroup_playlist_downloads,
            get_library_snapshot,
            get_library_priority,
            library_priority_add,
            library_get_config,
            library_set_config,
            library_reindex,
            ensure_sponsorblock_segments,
            ensure_music_meta,
            read_music_meta,
            ensure_lyrics,
            lookup_lyrics,
            read_lyrics,
            backfill_lyrics,
            backfill_music_meta,
            get_artist_info,
            read_artist_meta_sidecar,
            ensure_artist_meta_sidecar,
            music_artist_about,
            kickoff_playlist_download_sidecar,
            read_playlist_download_sidecar,
            find_playlist_sidecar_by_list_url,
            read_disk_playlist_user_meta,
            write_disk_playlist_user_meta,
            read_playlist_seen_file,
            write_playlist_seen_file,
            read_playlist_pending_joins,
            write_playlist_pending_joins,
            update_playlist_download_sidecar_metadata,
            update_playlist_download_sidecar_track,
            open_mini_player,
            open_music_mini_player,
            get_embedded_explorer_webview_url,
            update_tray_config,
            extract_frames,
            list_scrub_sprite_paths,
            ensure_poster_if_missing,
            delete_media,
            delete_media_batch,
            get_storage_stats,
            get_disk_space,
            clear_ruforge_cache,
            system_center_info,
            system_center_drives,
            system_center_storage,
            system_center_storage_cached,
            system_center_settings_backups,
            system_center_restore_settings,
            system_center_open_folder,
            eval_in_webview,
            is_linux_host,
            embedded_explorer_webview_label,
            ensure_embedded_explorer_bounds,
            set_embedded_explorer_visible,
            get_hardware_acceleration_pref,
            set_hardware_acceleration_pref,
            get_show_debugging_settings_pref,
            set_show_debugging_settings_pref,
            app_icon::candidate::set_candidate_app_icon,
            app_icon::candidate::candidate_app_icon_png,
            get_hardware_acceleration_browser_args,
            open_windows_sound_settings,
            probe_local_media_ffprobe,
            crate::commands::loudness::get_loudness_profile,
            crate::commands::loudness::queue::loudness_library_status,
            crate::commands::loudness::queue::loudness_measure_library,
            crate::commands::loudness::queue::loudness_stop,
            crate::commands::loudness::queue::loudness_set_auto,
            open_external_url,
            open_in_file_manager,
            get_subtitle_tracks,
            read_local_subtitle_vtt,
            crate::commands::comments_sidecar::read_video_comments_sidecar,
            crate::commands::comments_sidecar::ensure_video_comments_sidecar,
            get_ytdlp_update_status,
            download_ytdlp_update,
            get_deno_status,
            download_deno,
            crate::tools::install::install_tools,
            crate::tools::status::get_tools_status,
            crate::tools::codecs::install_codec_pack,
            crate::tools::codecs::install_codec_pack_in_terminal,
            show_island_overlay,
            crate::snap_layout::snap_bounds_update,
            crate::snap_layout::snap_bounds_detach,
            hide_island_overlay,
            app_is_foreground,
            sync_island_overlay_bounds,
            island_overlay_ready,
            island_cursor_position,
            island_follow_active_monitor,
            set_island_click_through,
            set_island_expanded,
            export_media_bundle,
            cancel_export_bundle,
            get_removable_drives,
            export_dest_dir_available,
            migrate_library_layout,
            list_recently_deleted,
            restore_recently_deleted,
            remove_recently_deleted_entry,
            read_music_playlists_file,
            write_music_playlists_file,
            read_settings_file,
            write_settings_file,
            crate::commands::download_queue_file::read_download_queue_file,
            crate::commands::download_queue_file::write_download_queue_file,
            crate::commands::playlist_progress::read_playlist_progress_file,
            crate::commands::playlist_progress::write_playlist_progress_file,
            read_library_tags_file,
            write_library_tags_file,
            library_info_descriptions,
            library_info_meta,
            read_playlist_text_file,
            write_playlist_text_file,
            playlist_paths_relocatable,
            music_listen_begin,
            music_listen_transfer,
            music_listen_accumulate,
            music_listen_end,
            music_listen_get_snapshot,
            music_listen_get_integrity,
            music_listen_rebuild_snapshot,
            music_listen_import_legacy,
            music_listen_clear,
            activity_record,
            activity_bump_counters,
            activity_query,
            activity_export,
            activity_clear,
            activity_watch_begin,
            activity_watch_accumulate,
            activity_watch_sponsor_skip,
            activity_watch_transfer,
            activity_watch_end,
            activity_backfill_report,
            stats_summary,
            stats_top,
            stats_calendar,
            stats_clock,
            stats_streaks,
            stats_bests,
            stats_item,
            stats_milestones,
            stats_take_milestone_notes,
            stats_grant_starter,
            crate::scheduled_gate::scheduled_status,
            crate::scheduled_gate::scheduled_invoke,
            crate::announcements::announcements_get,
            crate::announcements::announcements_ingest_debug,
            crate::announcements::vote::announcements_poll_tally,
            crate::announcements::vote::announcements_poll_vote,
            crate::announcements::react::peek_reactions,
            crate::announcements::react::peek_react,
            crate::companion::commands::companion_start,
            crate::companion::commands::companion_stop,
            crate::companion::commands::companion_status,
            crate::companion::commands::companion_qr_payload,
            crate::companion::commands::companion_sessions,
            crate::companion::commands::companion_revoke_all,
            crate::discord_rpc::commands::discord_rpc_set_enabled,
            crate::discord_rpc::commands::discord_rpc_set_activity,
            crate::discord_rpc::commands::discord_rpc_clear_activity,
            crate::discord_rpc::commands::discord_rpc_status,
            #[cfg(windows)]
            taskbar_thumbbar::sync_taskbar_transport,
            #[cfg(any(windows, target_os = "linux"))]
            media_controls::media_controls_sync,
            crate::webview_memory::webview_release_if_silent,
            $($games)*
        ]
    };
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    if let Some(code) = playlist_import_cli::run_terminal_command() {
        std::process::exit(code);
    }

    agent_profile::close_cdp_unless_agent();

    #[cfg(target_os = "linux")]
    linux_signals::install();

    #[allow(unused_mut)]
    let mut context = tauri::generate_context!();
    agent_profile::apply(&mut context);
    apply_hardware_acceleration_prefs_to_context(&mut context);

    #[cfg(target_os = "linux")]
    linux_env::apply(
        crate::hardware_acceleration::HardwareAccelerationDisk::load(&context.config().identifier)
            .hardware_acceleration,
    );

    #[cfg(windows)]
    {
        let app_id = windows_audio_brand::process_app_user_model_id(&context.config().identifier);
        windows_audio_brand::set_explicit_app_user_model_id(&app_id);
        windows_playback_qos::disable_background_execution_throttling();
    }

    let mut builder = tauri::Builder::default();

    #[cfg(ruforge_games)]
    {
        builder = crate::games::manage_state(builder);
    }

    type Handler = fn(tauri::ipc::Invoke<tauri::Wry>) -> bool;
    #[cfg(ruforge_games)]
    let handler: Handler = crate::games::with_commands!(invoke_handler_with);
    #[cfg(not(ruforge_games))]
    let handler: Handler = invoke_handler_with!();

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            // `tauri-plugin-single-instance` with the `deep-link` feature forwards argv to
            // `tauri-plugin-deep-link`, which emits `deep-link://new-url` on the running instance.
            playlist_import_cli::accept_from_args(app, &argv);
        }));
    }

    #[cfg(any(windows, target_os = "linux"))]
    {
        builder = builder.plugin(media_controls::explorer::init());
    }

    builder = builder
        .plugin(tauri_plugin_deep_link::init())
        .manage(AppConfig {
            minimize_to_tray: Mutex::new(true),
        })
        .manage(DownloadJobManager::default())
        .manage(ExportBundleState::default())
        .manage(RemovableDrivesState::default())
        .manage(crate::companion::CompanionState::new())
        .manage(crate::discord_rpc::DiscordRpcState::new())
        .manage(crate::commands::private_mailbox::PrivateMailbox::default())
        .manage(crate::file_drop::FileDropState::default())
        .manage(crate::playlist_import_cli::PendingPlaylistImport::default())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--silently"])))
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        // On Linux the plugin's link-click script would open links with RuForge's environment
        // (forced x11, AppImage paths); the frontend sends them through open_external_url instead.
        .plugin(
            tauri_plugin_opener::Builder::new()
                .open_js_links_on_click(!cfg!(target_os = "linux"))
                .build(),
        )
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(webview_permissions::init())
        .plugin(file_drop::init())
        .plugin(radial_nav_bridge::init())
        .plugin(nav_guard::init())
        .register_asynchronous_uri_scheme_protocol("asset", asset_protocol::handle)
        .plugin(
            tauri_plugin_log::Builder::new()
                .level(crate::debug_log::plugin_max_level())
                .filter(|meta| crate::debug_log::log_filter(meta))
                .build(),
        );

    builder
        .setup(app_setup::setup)
        .on_window_event(|window, event| {
            // Only the video mini registers system-wide shortcuts (ghost mode). Its JS cleanup
            // does not run if the webview dies, and a leftover registration keeps stealing those
            // keys from every other app.
            if window.label() == "mini" && matches!(event, tauri::WindowEvent::Destroyed) {
                use tauri_plugin_global_shortcut::GlobalShortcutExt;
                let _ = window.app_handle().global_shortcut().unregister_all();
            }
            #[cfg(any(windows, target_os = "linux"))]
            if matches!(event, tauri::WindowEvent::Destroyed) {
                media_controls::window_destroyed(window.label());
            }
            if window.label() == "main" {
                #[cfg(windows)]
                match event {
                    tauri::WindowEvent::Focused(true) => {
                        webview_memory::set_main_in_background(window.app_handle(), false);
                    }
                    tauri::WindowEvent::Resized(_) | tauri::WindowEvent::Focused(false) => {
                        let minimized = window.is_minimized().unwrap_or(false);
                        // Losing focus alone says nothing about a window hidden to the tray.
                        if minimized || matches!(event, tauri::WindowEvent::Resized(_)) {
                            webview_memory::set_main_in_background(window.app_handle(), minimized);
                        }
                    }
                    _ => {}
                }
                match event {
                    tauri::WindowEvent::Moved(_)
                    | tauri::WindowEvent::Resized(_)
                    | tauri::WindowEvent::ScaleFactorChanged { .. } => {
                        note_main_window_monitor(window.app_handle());
                        #[cfg(target_os = "linux")]
                        crate::commands::explorer_embed::linux_follow_main(window.app_handle());
                    }
                    #[cfg(target_os = "linux")]
                    tauri::WindowEvent::Focused(true) => {
                        crate::commands::explorer_embed::linux_follow_main(window.app_handle());
                    }
                    tauri::WindowEvent::ThemeChanged(theme) => {
                        app_icon::apply_brand_icons(window.app_handle(), *theme);
                    }
                    tauri::WindowEvent::CloseRequested { api, .. } => {
                        let state = window.state::<AppConfig>();
                        let minimize_to_tray = *state.minimize_to_tray.lock().unwrap();
                        if minimize_to_tray && tray_host::available() {
                            note_main_window_monitor(window.app_handle());
                            let _ = window.hide();
                            #[cfg(windows)]
                            webview_memory::set_main_in_background(window.app_handle(), true);
                            #[cfg(target_os = "linux")]
                            crate::commands::explorer_embed::linux_main_hidden(window.app_handle());
                            api.prevent_close();
                            let _ = window.app_handle().emit_to(
                                EventTarget::webview_window("main"),
                                MAIN_HIDDEN_EVENT,
                                (),
                            );
                        } else {
                            destroy_games_windows(window.app_handle());
                            // The island and mini players outlive main (the island stays up
                            // while music plays), so closing main alone left the process and
                            // tray icon running. ExitRequested still flushes and stops Discord.
                            window.app_handle().exit(0);
                        }
                    }
                    tauri::WindowEvent::Destroyed => {
                        destroy_games_windows(window.app_handle());
                        #[cfg(windows)]
                        taskbar_thumbbar::on_main_destroyed();
                        #[cfg(target_os = "linux")]
                        linux_launcher::clear();
                    }
                    _ => {}
                }
            }
        })
        .invoke_handler(handler)
        .build(context)
        .expect("error while building tauri application")
        .run(|app_handle, event| {
            if let tauri::RunEvent::ExitRequested { .. } = event {
                crate::commands::activity_log::flush_counters(app_handle);
                if let Some(state) = app_handle.try_state::<crate::discord_rpc::DiscordRpcState>() {
                    state.shutdown();
                }
            }
            // Windows kills children through job objects; elsewhere shell-plugin children have
            // no kernel hook and the download group is outside RuForge's own, so sweep what is
            // left. On Linux the
            // termination signals run the same sweep (linux_signals).
            #[cfg(unix)]
            if matches!(event, tauri::RunEvent::Exit) {
                crate::child_job::kill_all_children();
            }
        });
}
