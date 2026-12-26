//! Embedded YouTube surfaces (Explorer and Music Explore) on Linux are child `WebviewWindow`s
//! parented to `main`, positioned in screen space. Tauri packs in-window child webviews into
//! main's GtkBox (wry `add_to_container`, `pack_start(expand)`), which shrinks the main UI and
//! puts the YouTube page in a pane below it instead of over the content area.

use std::sync::Mutex;

use tauri::{AppHandle, Manager};

#[cfg(not(target_os = "linux"))]
use tauri::{LogicalPosition, LogicalSize};

#[cfg(target_os = "linux")]
use tauri::{Url, WebviewUrl, WebviewWindowBuilder};

#[cfg(target_os = "linux")]
use crate::app_window::build_app_window;

#[cfg(target_os = "linux")]
const LINUX_EXPLORER_LABEL: &str = "explorer-surface";

/// One Linux surface window. Music keeps the label its in-window webview has on Windows, so
/// `eval_in_webview`, capabilities, the nav guard and media controls find it unchanged.
#[cfg(target_os = "linux")]
struct LinuxSurface {
    label: &'static str,
    home: &'static str,
    host_suffix: &'static str,
    title: &'static str,
}

#[cfg(target_os = "linux")]
const LINUX_SURFACES: [LinuxSurface; 2] = [
    LinuxSurface {
        label: LINUX_EXPLORER_LABEL,
        home: "https://www.youtube.com",
        host_suffix: "youtube.com",
        title: "RuForge Explorer",
    },
    LinuxSurface {
        label: "music-explore-view",
        home: "https://music.youtube.com",
        host_suffix: "youtube.com",
        title: "RuForge Music",
    },
];

/// In-window children a previous build (or a page from before an HMR reload) may have left in
/// main's GtkBox. Closing them gives main its full height back.
#[cfg(target_os = "linux")]
const LINUX_LEGACY_CHILD_LABELS: [&str; 3] =
    ["explorer-view", "music-explore-view", "explorer-session-probe"];

#[cfg(target_os = "linux")]
#[derive(Clone, Copy)]
struct SurfaceState {
    /// Content-area rect in main's logical client coordinates, as the page last reported it.
    logical: Option<(f64, f64, f64, f64)>,
    /// The page wants this surface up; main hiding to the tray hides it without clearing this.
    wanted_visible: bool,
    last_physical: Option<(i32, i32, u32, u32)>,
    /// The rect a configure check already put back once, so a WM that keeps refusing it cannot
    /// make us loop.
    corrected_for: Option<(i32, i32, u32, u32)>,
}

#[cfg(target_os = "linux")]
const EMPTY_SURFACE_STATE: SurfaceState = SurfaceState {
    logical: None,
    wanted_visible: false,
    last_physical: None,
    corrected_for: None,
};

#[cfg(target_os = "linux")]
static LINUX_CREATE_LOCK: Mutex<()> = Mutex::new(());

#[cfg(target_os = "linux")]
static LINUX_SURFACE_STATE: Mutex<[SurfaceState; 2]> =
    Mutex::new([EMPTY_SURFACE_STATE; 2]);

#[cfg(not(target_os = "linux"))]
static LAST_IN_WINDOW_LOGICAL_BOUNDS: Mutex<Option<(i32, i32, u32, u32)>> = Mutex::new(None);

#[tauri::command]
pub fn is_linux_host() -> bool {
    cfg!(target_os = "linux")
}

#[tauri::command]
pub fn embedded_explorer_webview_label() -> String {
    #[cfg(target_os = "linux")]
    {
        return LINUX_EXPLORER_LABEL.to_string();
    }
    #[cfg(not(target_os = "linux"))]
    {
        "explorer-view".to_string()
    }
}

/// `surface` is `"explorer"` (default) or `"music"`; only Linux uses `"music"` and `url`
/// (start page, used when the surface window is created). Returns true when the surface was
/// just created, so the caller can inject its scripts.
#[tauri::command]
pub fn ensure_embedded_explorer_bounds(
    app: AppHandle,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    surface: Option<String>,
    url: Option<String>,
) -> Result<bool, String> {
    #[cfg(target_os = "linux")]
    {
        let idx = linux_surface_index(surface.as_deref())?;
        return linux_ensure_surface_bounds(&app, idx, x, y, width, height, url.as_deref());
    }

    #[cfg(not(target_os = "linux"))]
    {
        let _ = (surface, url);
        sync_in_window_child_bounds(&app, x, y, width, height).map(|()| false)
    }
}

#[tauri::command]
pub fn set_embedded_explorer_visible(
    app: AppHandle,
    visible: bool,
    surface: Option<String>,
) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    {
        let idx = linux_surface_index(surface.as_deref())?;
        if let Ok(mut state) = LINUX_SURFACE_STATE.lock() {
            state[idx].wanted_visible = visible;
            if !visible {
                state[idx].last_physical = None;
            }
        }
        let Some(win) = app.get_webview_window(LINUX_SURFACES[idx].label) else {
            return Ok(());
        };
        if visible {
            // Remembered above; following main shows it once main is back.
            if !linux_main_on_screen(app.get_window("main").as_ref()) {
                return Ok(());
            }
            win.show().map_err(|e| e.to_string())?;
        } else {
            win.hide().map_err(|e| e.to_string())?;
        }
        return Ok(());
    }

    #[cfg(not(target_os = "linux"))]
    {
        let _ = surface;
        let Some(webview) = app.get_webview("explorer-view") else {
            return Ok(());
        };
        if visible {
            webview.show().map_err(|e| e.to_string())?;
        } else {
            webview.hide().map_err(|e| e.to_string())?;
        }
        Ok(())
    }
}

#[cfg(not(target_os = "linux"))]
fn sync_in_window_child_bounds(
    app: &AppHandle,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
) -> Result<(), String> {
    let lx = x.round() as i32;
    let ly = y.round() as i32;
    let lw = width.round().max(1.0) as u32;
    let lh = height.round().max(1.0) as u32;

    let mut cache = LAST_IN_WINDOW_LOGICAL_BOUNDS
        .lock()
        .map_err(|_| "explorer bounds cache poisoned".to_string())?;
    if *cache == Some((lx, ly, lw, lh)) {
        return Ok(());
    }
    *cache = Some((lx, ly, lw, lh));
    drop(cache);

    let Some(webview) = app.get_webview("explorer-view") else {
        return Ok(());
    };
    webview
        .set_position(LogicalPosition::new(lx as f64, ly as f64))
        .map_err(|e| e.to_string())?;
    webview
        .set_size(LogicalSize::new(lw as f64, lh as f64))
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(target_os = "linux")]
fn linux_surface_index(surface: Option<&str>) -> Result<usize, String> {
    match surface.unwrap_or("explorer") {
        "explorer" => Ok(0),
        "music" => Ok(1),
        other => Err(format!("unknown explorer surface: {other}")),
    }
}

#[cfg(target_os = "linux")]
fn linux_close_legacy_in_window_children(app: &AppHandle) {
    for label in LINUX_LEGACY_CHILD_LABELS {
        if let Some(legacy) = app.get_webview(label) {
            if legacy.window().label() != label {
                let _ = legacy.close();
            }
        }
    }
}

/// The start page when it is an https YouTube address, else the surface's home page.
#[cfg(target_os = "linux")]
fn linux_start_url(surface: &LinuxSurface, requested: Option<&str>) -> Result<Url, String> {
    if let Some(url) = requested.and_then(|raw| Url::parse(raw.trim()).ok()) {
        let host_ok = url.host_str().is_some_and(|h| {
            h == surface.host_suffix || h.ends_with(&format!(".{}", surface.host_suffix))
        });
        if url.scheme() == "https" && host_ok {
            return Ok(url);
        }
    }
    Url::parse(surface.home).map_err(|e| e.to_string())
}

#[cfg(target_os = "linux")]
fn linux_ensure_surface_window(
    app: &AppHandle,
    idx: usize,
    url: Option<&str>,
) -> Result<(tauri::WebviewWindow, bool), String> {
    let surface = &LINUX_SURFACES[idx];
    if let Some(w) = app.get_webview_window(surface.label) {
        return Ok((w, false));
    }

    let _guard = LINUX_CREATE_LOCK
        .lock()
        .map_err(|_| "explorer surface lock poisoned".to_string())?;
    if let Some(w) = app.get_webview_window(surface.label) {
        return Ok((w, false));
    }

    linux_close_legacy_in_window_children(app);

    let main = app
        .get_window("main")
        .ok_or_else(|| "main window not found".to_string())?;

    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("explorer-data");

    let builder = WebviewWindowBuilder::new(
        app,
        surface.label,
        WebviewUrl::External(linux_start_url(surface, url)?),
    )
    .title(surface.title)
    .transient_for_raw(&main.gtk_window().map_err(|e| e.to_string())?)
    .decorations(false)
    .shadow(false)
    .skip_taskbar(true)
    .focused(false)
    .visible(false)
    // Not `resizable(false)`: GTK pins a fixed-size window's min and max hints to its child's
    // natural size, which WebKit reports as the page's full content size, so the surface grew
    // to YouTube's layout (up to the monitor work area). `linux_apply_geometry` pins the hints
    // to RuForge's rect instead; with min equal to max the WM also refuses the edge drag Tauri
    // starts for undecorated resizable windows, and the click still reaches the page.
    .resizable(true)
    .inner_size(800.0, 600.0)
    // No Chrome user agent here: on WebKitGTK it makes YouTube serve code paths the engine lacks.
    .data_directory(data_dir);
    let window = build_app_window(app, builder)?;
    if let Ok(mut state) = LINUX_SURFACE_STATE.lock() {
        state[idx].last_physical = None;
    }
    linux_on_gtk_main(app, {
        let window = window.clone();
        let app = app.clone();
        move || {
            // `focused(false)` only covers the first map; the surface is hidden and shown on
            // every tab switch and must not take focus from main each time.
            if let Ok(gtk_win) = window.gtk_window() {
                use gtk::prelude::GtkWindowExt;
                gtk_win.set_focus_on_map(false);
                linux_watch_surface(&app, idx, &gtk_win);
            }
            linux_watch_main(&app);
        }
    });
    Ok((window, true))
}

/// Runs `f` now when already on the GTK main thread, so it lands before a following show.
#[cfg(target_os = "linux")]
fn linux_on_gtk_main(app: &AppHandle, f: impl FnOnce() + Send + 'static) {
    if gtk::is_initialized_main_thread() {
        f();
    } else {
        let _ = app.run_on_main_thread(f);
    }
}

/// Main can be hidden or iconified by paths other than the tray (layout editor, dev server
/// guard, a WM that leaves transients mapped). Main's own GTK state is the one signal all share.
#[cfg(target_os = "linux")]
fn linux_watch_main(app: &AppHandle) {
    use gtk::gdk::WindowState;
    use gtk::prelude::WidgetExt;
    use std::sync::atomic::{AtomicBool, Ordering};
    static WATCHING: AtomicBool = AtomicBool::new(false);
    if WATCHING.load(Ordering::Relaxed) {
        return;
    }
    let Some(main) = app.get_window("main") else {
        return;
    };
    let Ok(gtk_main) = main.gtk_window() else {
        return;
    };
    WATCHING.store(true, Ordering::Relaxed);
    let on_state = app.clone();
    gtk_main.connect_window_state_event(move |_, event| {
        let gone = WindowState::ICONIFIED | WindowState::WITHDRAWN;
        if event.new_window_state().intersects(gone) {
            linux_defer(&on_state, linux_main_hidden);
        } else {
            linux_defer(&on_state, linux_follow_main);
        }
        gtk::glib::Propagation::Proceed
    });
    let on_unmap = app.clone();
    gtk_main.connect_unmap(move |_| linux_defer(&on_unmap, linux_main_hidden));
    let on_map = app.clone();
    gtk_main.connect_map(move |_| linux_defer(&on_map, linux_follow_main));
}

/// Closing main destroys its GtkWindow while tauri-runtime-wry holds its window table mutably
/// borrowed, and the destroy emits `unmap` synchronously. A Tauri window call from inside that
/// signal borrows the table again and panics in a callback that cannot unwind, aborting the app
/// before the exit cleanup runs. Running after the signal returns keeps every borrow apart.
#[cfg(target_os = "linux")]
fn linux_defer(app: &AppHandle, run: fn(&AppHandle)) {
    let app = app.clone();
    gtk::glib::idle_add_local_once(move || run(&app));
}

#[cfg(target_os = "linux")]
fn linux_main_on_screen(main: Option<&tauri::Window>) -> bool {
    main.is_some_and(|m| m.is_visible().unwrap_or(false) && !m.is_minimized().unwrap_or(false))
}

#[cfg(target_os = "linux")]
fn linux_ensure_surface_bounds(
    app: &AppHandle,
    idx: usize,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    url: Option<&str>,
) -> Result<bool, String> {
    let (surface, created) = linux_ensure_surface_window(app, idx, url)?;
    {
        let mut state = LINUX_SURFACE_STATE
            .lock()
            .map_err(|_| "explorer bounds cache poisoned".to_string())?;
        state[idx].logical = Some((x, y, width, height));
        state[idx].wanted_visible = true;
    }
    // Remembered above; following main places it once main is back on screen.
    if linux_main_on_screen(app.get_window("main").as_ref()) {
        linux_place_surface(app, idx, &surface)?;
    }
    Ok(created)
}

/// Moves `surface` over main's content rect and shows it. Screen position = main's origin plus
/// the page's client rect, so it has to be redone whenever main moves, resizes or rescales.
#[cfg(target_os = "linux")]
fn linux_place_surface(
    app: &AppHandle,
    idx: usize,
    surface: &tauri::WebviewWindow,
) -> Result<(), String> {
    let main = app
        .get_window("main")
        .ok_or_else(|| "main window not found".to_string())?;
    let Some((x, y, width, height)) = LINUX_SURFACE_STATE
        .lock()
        .map_err(|_| "explorer bounds cache poisoned".to_string())?[idx]
        .logical
    else {
        return Ok(());
    };

    let scale = main.scale_factor().map_err(|e| e.to_string())?;
    let outer = main.outer_position().map_err(|e| e.to_string())?;

    let pw = ((width * scale).round() as u32).max(1);
    let ph = ((height * scale).round() as u32).max(1);
    let px = outer.x + (x * scale).round() as i32;
    let py = outer.y + (y * scale).round() as i32;

    let visible = surface.is_visible().unwrap_or(false);
    {
        let mut state = LINUX_SURFACE_STATE
            .lock()
            .map_err(|_| "explorer bounds cache poisoned".to_string())?;
        if visible && state[idx].last_physical == Some((px, py, pw, ph)) {
            return Ok(());
        }
        state[idx].last_physical = Some((px, py, pw, ph));
    }

    linux_apply_geometry(app, surface, (px, py, pw, ph));
    if !visible {
        surface.show().map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// A physical screen rect in GTK units (GTK3 scales by a whole factor).
#[cfg(target_os = "linux")]
fn linux_gtk_rect(physical: (i32, i32, u32, u32), scale: i32) -> (i32, i32, i32, i32) {
    let scale = f64::from(scale.max(1));
    let unit = |v: f64| (v / scale).round() as i32;
    let (x, y, w, h) = physical;
    (unit(f64::from(x)), unit(f64::from(y)), unit(f64::from(w)).max(1), unit(f64::from(h)).max(1))
}

/// Equal min and max hints make RuForge's rect the only size GTK and the WM accept, whatever
/// natural size WebKit reports after a page swap. One GTK call sequence so the hints are in
/// place before the resize is negotiated.
#[cfg(target_os = "linux")]
fn linux_apply_geometry(
    app: &AppHandle,
    surface: &tauri::WebviewWindow,
    physical: (i32, i32, u32, u32),
) {
    let surface = surface.clone();
    linux_on_gtk_main(app, move || {
        use gtk::gdk::{Geometry, Gravity, WindowHints};
        use gtk::prelude::{GtkWindowExt, WidgetExt};
        let Ok(gtk_win) = surface.gtk_window() else {
            return;
        };
        let (x, y, w, h) = linux_gtk_rect(physical, gtk_win.scale_factor());
        let pinned = Geometry::new(w, h, w, h, 0, 0, 0, 0, 0.0, 0.0, Gravity::NorthWest);
        gtk_win.set_geometry_hints(
            None::<&gtk::Widget>,
            Some(&pinned),
            WindowHints::MIN_SIZE | WindowHints::MAX_SIZE,
        );
        gtk_win.resize(w, h);
        gtk_win.move_(x, y);
    });
}

/// Anything that still moves or resizes the surface on its own (a WM constraint, a GTK
/// renegotiation) gets RuForge's rect back once the configure settles.
#[cfg(target_os = "linux")]
fn linux_watch_surface(app: &AppHandle, idx: usize, gtk_win: &gtk::ApplicationWindow) {
    use gtk::prelude::WidgetExt;
    let app = app.clone();
    gtk_win.connect_configure_event(move |win, _| {
        let (app, win) = (app.clone(), win.clone());
        gtk::glib::idle_add_local_once(move || linux_check_surface_geometry(&app, idx, &win));
        false
    });
}

#[cfg(target_os = "linux")]
fn linux_check_surface_geometry(app: &AppHandle, idx: usize, win: &gtk::ApplicationWindow) {
    use gtk::prelude::{GtkWindowExt, WidgetExt};
    let Some(gdk_win) = win.window().filter(|_| win.is_visible()) else {
        return;
    };
    let (_, x, y) = gdk_win.origin();
    let (w, h) = win.size();
    {
        let Ok(mut state) = LINUX_SURFACE_STATE.lock() else {
            return;
        };
        let s = &mut state[idx];
        let wanted = s.wanted_visible;
        let Some(expected) = s.last_physical.filter(|&p| wanted && s.corrected_for != Some(p)) else {
            return;
        };
        if linux_gtk_rect(expected, win.scale_factor()) == (x, y, w, h) {
            return;
        }
        s.corrected_for = Some(expected);
        s.last_physical = None;
    }
    if let Some(surface) = app.get_webview_window(LINUX_SURFACES[idx].label) {
        let _ = linux_place_surface(app, idx, &surface);
    }
}

/// Main moved, resized, rescaled or regained focus: keep each wanted surface glued to its rect.
/// The page only re-reports bounds when its DOM rect changes, which a window move never does.
#[cfg(target_os = "linux")]
pub fn linux_follow_main(app: &AppHandle) {
    if !linux_main_on_screen(app.get_window("main").as_ref()) {
        return;
    }
    let wanted: Vec<usize> = match LINUX_SURFACE_STATE.lock() {
        Ok(state) => (0..LINUX_SURFACES.len())
            .filter(|&i| state[i].wanted_visible && state[i].logical.is_some())
            .collect(),
        Err(_) => return,
    };
    for idx in wanted {
        if let Some(surface) = app.get_webview_window(LINUX_SURFACES[idx].label) {
            let _ = linux_place_surface(app, idx, &surface);
        }
    }
}

/// Main went to the tray or was hidden or iconified: a transient window is not always unmapped
/// with its parent on X11.
#[cfg(target_os = "linux")]
pub fn linux_main_hidden(app: &AppHandle) {
    for (idx, surface) in LINUX_SURFACES.iter().enumerate() {
        if let Some(win) = app.get_webview_window(surface.label) {
            let _ = win.hide();
        }
        if let Ok(mut state) = LINUX_SURFACE_STATE.lock() {
            state[idx].last_physical = None;
        }
    }
}

#[cfg(all(test, target_os = "linux"))]
mod tests {
    use super::*;

    #[test]
    fn surface_names_map_to_labels() {
        assert_eq!(LINUX_SURFACES[linux_surface_index(None).unwrap()].label, "explorer-surface");
        assert_eq!(
            LINUX_SURFACES[linux_surface_index(Some("music")).unwrap()].label,
            "music-explore-view"
        );
        assert!(linux_surface_index(Some("main")).is_err());
    }

    #[test]
    fn gtk_rect_divides_by_the_whole_scale() {
        assert_eq!(linux_gtk_rect((560, 80, 1600, 900), 2), (280, 40, 800, 450));
        assert_eq!(linux_gtk_rect((281, -3, 1, 1), 1), (281, -3, 1, 1));
        assert_eq!(linux_gtk_rect((10, 10, 1, 1), 2), (5, 5, 1, 1));
        assert_eq!(linux_gtk_rect((10, 10, 300, 200), 0), (10, 10, 300, 200));
    }

    #[test]
    fn start_url_only_accepts_https_youtube() {
        let music = &LINUX_SURFACES[1];
        let ok = linux_start_url(music, Some("https://music.youtube.com/search?q=x")).unwrap();
        assert_eq!(ok.as_str(), "https://music.youtube.com/search?q=x");
        for bad in [
            "http://music.youtube.com/",
            "https://evilyoutube.com/",
            "https://youtube.com.evil.net/",
            "javascript:alert(1)",
            "file:///etc/passwd",
        ] {
            assert_eq!(linux_start_url(music, Some(bad)).unwrap().as_str(), "https://music.youtube.com/");
        }
        assert_eq!(linux_start_url(music, None).unwrap().as_str(), "https://music.youtube.com/");
    }
}
