//! Games (paid extra): detection, guides, glance, in-game overlay and layout editor.
//!
//! `build.rs` sets `cfg(ruforge_games)` when this file exists. Core code reaches in only through
//! the entry points below, each behind that cfg, so a tree without `src/games/` still builds.

pub mod game_detect;
pub mod game_folder;
pub mod game_icon;
pub mod game_install;
pub mod game_installed;
pub mod game_library;
#[cfg(target_os = "linux")]
pub mod game_linux_paths;
pub mod game_match;
pub mod game_overlay;
pub mod game_search;
pub mod game_video;
pub mod glance;
pub mod glance_adblock;
pub mod glance_popout;
pub mod guides;
pub mod layout_editor;
pub mod ranks;
pub mod steam_assets;
pub mod trust;

/// Latest-value private mailbox slots owned by Games.
pub const MAILBOX_SLOT_KEYS: &[&str] = &["game-state", "game-overlay-fg", "game-overlay-state"];

/// Private mailbox queues owned by Games.
pub const MAILBOX_QUEUE_KEYS: &[&str] = &["game-layout-save", "game-glance-layout-save", "game-overlay-action"];

/// Managed state the Games commands read.
pub fn manage_state(builder: tauri::Builder<tauri::Wry>) -> tauri::Builder<tauri::Wry> {
    builder.manage(game_detect::GameDetectState::default())
}

/// Tears down the in-game windows when the main window goes away, so neither outlives the app.
pub fn destroy_windows(app: &tauri::AppHandle) {
    glance_popout::destroy_glance_popout(app);
    game_overlay::destroy_game_overlay(app);
}

/// Passes every Games command path to `$callback!`. `tauri::generate_handler!` takes no per-item
/// cfg, so `lib.rs` builds one handler with this list and one without.
macro_rules! with_commands {
    ($callback:ident) => {
        $callback!(
            crate::games::game_video::game_video_search,
            crate::games::game_detect::game_detect_configure,
            crate::games::game_detect::game_detect_list_windows,
            crate::games::game_install::game_install_resolve,
            crate::games::game_installed::game_installed_list,
            crate::games::game_installed::game_installed_icon,
            crate::games::game_installed::game_installed_adopt,
            crate::games::game_icon::game_icon_save,
            crate::games::game_icon::game_icon_delete,
            crate::games::game_icon::game_icons_get,
            crate::games::game_icon::game_art_get,
            crate::games::game_search::game_search,
            crate::games::game_search::game_details,
            crate::games::game_search::game_details_xbox,
            crate::games::steam_assets::steam_assets_get,
            crate::games::game_installed::game_icons_repair,
            crate::games::guides::guides_index,
            crate::games::guides::guides_game,
            crate::games::guides::guides_submit,
            crate::games::guides::guides_site_preview,
            crate::games::guides::guides_site_icon,
            crate::games::glance::glance_open,
            crate::games::glance::glance_place,
            crate::games::glance::glance_holes,
            crate::games::glance::glance_reload,
            crate::games::glance::glance_find,
            crate::games::glance::glance_find_stop,
            crate::games::glance::glance_close,
            crate::games::glance::glance_popout_page_open,
            crate::games::glance::glance_popout_page_place,
            crate::games::glance::glance_popout_page_close,
            crate::games::glance_popout::glance_popout_open,
            crate::games::glance_popout::glance_popout_session,
            crate::games::glance_popout::glance_popout_update_pin,
            crate::games::glance_popout::glance_popout_close,
            crate::games::glance_popout::glance_popout_is_open,
            crate::games::glance_popout::glance_popout_set_opacity,
            crate::games::glance_popout::glance_popout_set_ghosted,
            crate::games::glance_popout::glance_popout_is_ghosted,
            crate::games::glance_popout::glance_popout_unghost,
            crate::games::game_overlay::game_overlay_set_enabled,
            crate::games::game_overlay::game_overlay_fg_state,
            crate::games::game_overlay::game_overlay_is_exclusive_fullscreen,
            crate::games::game_overlay::game_overlay_is_open,
            crate::games::game_overlay::game_overlay_session,
            crate::games::game_overlay::game_overlay_open,
            crate::games::game_overlay::game_overlay_close,
            crate::games::game_overlay::game_overlay_toggle,
            crate::games::game_overlay::game_overlay_set_arrange,
            crate::games::game_overlay::game_overlay_raise_arrange,
            crate::games::glance_adblock::glance_adblock_status,
            crate::games::glance_adblock::glance_adblock_install,
            crate::games::glance_adblock::glance_adblock_remove,
            crate::games::layout_editor::open_layout_editor,
            crate::games::layout_editor::layout_editor_session,
            crate::games::layout_editor::layout_editor_finish,
            crate::games::layout_editor::layout_editor_active,
            crate::games::ranks::games_rank_stats,
        )
    };
}
pub(crate) use with_commands;
