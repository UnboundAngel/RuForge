//! GTK3 drag source for library files. The `drag` crate builds unencoded `file://` URIs on Linux,
//! so a name with a space or `#` would reach the file manager mangled; this builds them properly.
//!
//! Unlike OLE's DoDragDrop, a GTK drag returns as soon as it starts and the main loop keeps
//! running, so the command waits for GTK's own end signal before it settles: the page keys its
//! drag-out state on that, and a drag carried back onto RuForge must not look like a new drop.

use std::cell::{Cell, RefCell};
use std::path::{Path, PathBuf};
use std::rc::Rc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use gtk::gdk::prelude::DeviceExt;
use gtk::glib::translate::{ToGlibPtr, ToGlibPtrMut};
use gtk::glib::{Propagation, SignalHandlerId};
use gtk::prelude::*;
use percent_encoding::{utf8_percent_encode, AsciiSet, CONTROLS};
use tauri::{AppHandle, Webview};
use tokio::sync::oneshot;

use super::linux_icon::DragIcon;

/// Set from the drag's start to GTK's `drag-end`, which also comes after the slide back of a
/// failed drag: a new drag started during it would get the old drag's end and lose its handlers.
/// The webview's drop watcher reads it so RuForge's own files carried back in are never parked as
/// a drop from the file manager.
static DRAGGING_OUT: AtomicBool = AtomicBool::new(false);

pub fn dragging_out() -> bool {
    DRAGGING_OUT.load(Ordering::Relaxed)
}

thread_local! {
    /// GTK's drag icon. Back over RuForge the page draws its own card and lights its drop zones, so
    /// this one steps aside there.
    static ICON: RefCell<Option<gtk::Widget>> = const { RefCell::new(None) };
    /// Bumped on every enter, leave and drop, so a deferred show can tell a later one overtook it.
    static HOVER_TURN: Cell<u64> = const { Cell::new(0) };
}

/// The webview's drag watcher reports this drag entering (or dropping on) the page with `true` and
/// leaving it with `false`. Main thread only.
pub fn over_app(over: bool) {
    if !dragging_out() {
        return;
    }
    let turn = HOVER_TURN.with(|t| {
        let next = t.get().wrapping_add(1);
        t.set(next);
        next
    });
    if over {
        show_icon(false);
        return;
    }
    // GTK sends drag-leave right before drag-drop too; showing the card there would put it back over
    // the page's own card for as long as the page takes to answer the drop.
    gtk::glib::idle_add_local_once(move || {
        if HOVER_TURN.with(Cell::get) == turn {
            show_icon(true);
        }
    });
}

fn show_icon(visible: bool) {
    ICON.with(|icon| {
        if let Some(card) = icon.borrow().as_ref() {
            card.set_visible(visible);
        }
    });
}

/// GTK's drag grab takes the real button release, and the stand-in release GTK sends at the end goes
/// to the drag source, the window, never down to the view. WebKit then still counts the button as
/// held and turns the next press into a pointermove, so the page sees no pointerdown and the first
/// drag after this one does nothing. The view gets its release here, clamped inside it so WebKit has
/// an element to send the pointerup to.
fn release_button(view: &gtk::Widget, context: &gtk::gdk::DragContext) {
    let Some(window) = view.window() else {
        return;
    };
    let device = context.device();
    let (_, x, y, _) = window.device_position_double(&device);
    let (_, root_x, root_y) = device.position_double();
    let cx = x.clamp(0.0, f64::from((view.allocated_width() - 1).max(0)));
    let cy = y.clamp(0.0, f64::from((view.allocated_height() - 1).max(0)));
    let mut event = gtk::gdk::Event::new(gtk::gdk::EventType::ButtonRelease);
    event.set_device(Some(&device));
    event.set_source_device(Some(&device));
    // SAFETY: a button event this function owns; gdk_event_free drops the window reference set here.
    unsafe {
        let raw: *mut gtk::gdk::ffi::GdkEvent = event.to_glib_none_mut().0;
        let button = &mut (*raw).button;
        button.window = window.to_glib_full();
        button.send_event = 1;
        button.time = gtk::current_event_time();
        button.x = cx;
        button.y = cy;
        button.x_root = root_x + cx - x;
        button.y_root = root_y + cy - y;
        button.button = 1;
    }
    view.event(&event);
}

/// Everything outside RFC 3986 unreserved characters and `/` is escaped.
const URI_PATH: &AsciiSet = &CONTROLS
    .add(b' ')
    .add(b'"')
    .add(b'#')
    .add(b'%')
    .add(b'<')
    .add(b'>')
    .add(b'?')
    .add(b'[')
    .add(b']')
    .add(b'\\')
    .add(b'^')
    .add(b'`')
    .add(b'{')
    .add(b'|')
    .add(b'}');

pub fn file_uri(path: &Path) -> Option<String> {
    let s = path.to_str()?;
    s.starts_with('/').then(|| format!("file://{}", utf8_percent_encode(s, URI_PATH)))
}

/// Settles once the drag is over: dropped, cancelled or refused by whatever was under the cursor.
pub async fn run(app: &AppHandle, webview: &Webview, files: Vec<PathBuf>) -> Result<(), String> {
    let uris: Vec<String> = files.iter().filter_map(|f| file_uri(f)).collect();
    if uris.is_empty() {
        return Err("None of those files can be dragged out".into());
    }
    let icon_app = app.clone();
    let first = files[0].clone();
    // Reads and decodes the cover, so it stays off the UI thread.
    let icon = tauri::async_runtime::spawn_blocking(move || DragIcon::load(&icon_app, &first))
        .await
        .map_err(|e| e.to_string())?;
    let (started_tx, started_rx) = oneshot::channel();
    let (ended_tx, ended_rx) = oneshot::channel();
    webview
        .with_webview(move |platform| {
            let view: gtk::Widget = platform.inner().upcast();
            let _ = started_tx.send(begin(&view, uris, icon, ended_tx));
        })
        .map_err(|e| e.to_string())?;
    tokio::time::timeout(Duration::from_secs(5), started_rx)
        .await
        .map_err(|_| "the file drag did not start".to_string())?
        .map_err(|_| "the file drag did not start".to_string())??;
    // An error here means the handlers were dropped with the window, which ends the drag too.
    let _ = ended_rx.await;
    Ok(())
}

/// The end of the drag, told once: GTK emits `drag-failed` before `drag-end` on a cancel, and the
/// failed one is the earlier, before GTK slides the icon back.
type Ended = Rc<RefCell<Option<oneshot::Sender<()>>>>;

fn settle(ended: &Ended) {
    if let Some(tx) = ended.borrow_mut().take() {
        let _ = tx.send(());
    }
}

fn release(win: &gtk::Widget, ids: &RefCell<Vec<SignalHandlerId>>, ended: &Ended) {
    for id in ids.borrow_mut().drain(..) {
        win.disconnect(id);
    }
    win.drag_source_unset();
    ICON.with(|icon| icon.borrow_mut().take());
    DRAGGING_OUT.store(false, Ordering::Relaxed);
    settle(ended);
}

/// The window stays the drag source: WebKit's own drag handlers on the view would answer a drag
/// they did not start.
fn begin(view: &gtk::Widget, uris: Vec<String>, icon: DragIcon, ended: oneshot::Sender<()>) -> Result<(), String> {
    if dragging_out() {
        return Err("A file drag is already running".into());
    }
    let toplevel = view.toplevel().ok_or("the window is gone")?;
    let win = &toplevel;
    // Copy only: a drop target must never be offered a move of the user's library file.
    let action = gtk::gdk::DragAction::COPY;
    win.drag_source_set(gtk::gdk::ModifierType::BUTTON1_MASK, &[], action);
    win.drag_source_add_uri_targets();
    let ended: Ended = Rc::new(RefCell::new(Some(ended)));
    let ids: Rc<RefCell<Vec<SignalHandlerId>>> = Rc::default();
    let get_id = win.connect_drag_data_get(move |_, _, data, _, _| {
        let refs: Vec<&str> = uris.iter().map(String::as_str).collect();
        data.set_uris(&refs);
    });
    // Without an icon of its own GTK shows the theme's generic file icon, which rendered broken.
    let begin_id = win.connect_drag_begin(move |w, context| {
        let card = icon.attach(context, w.scale_factor());
        ICON.with(|slot| slot.replace(Some(card)));
    });
    let failed_ended = ended.clone();
    let failed_id = win.connect_drag_failed(move |_, _, _| {
        settle(&failed_ended);
        // Keeps GTK's slide back to where the drag left the window.
        Propagation::Proceed
    });
    let end_ids = ids.clone();
    let end_ended = ended.clone();
    let end_view = view.clone();
    let end_id = win.connect_drag_end(move |w, context| {
        release_button(&end_view, context);
        release(w, &end_ids, &end_ended);
    });
    ids.borrow_mut().extend([get_id, begin_id, failed_id, end_id]);

    DRAGGING_OUT.store(true, Ordering::Relaxed);
    let started = win
        .drag_source_get_target_list()
        .and_then(|targets| win.drag_begin_with_coordinates(&targets, action, 1, None, -1, -1));
    if started.is_none() {
        release(win, &ids, &ended);
        return Err("the file drag failed".into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_reserved_characters() {
        let uri = file_uri(Path::new("/home/a/My Song #1 (live).mp3")).unwrap();
        assert_eq!(uri, "file:///home/a/My%20Song%20%231%20(live).mp3");
    }

    #[test]
    fn keeps_non_ascii_as_utf8_escapes() {
        assert_eq!(file_uri(Path::new("/m/é.mp3")).unwrap(), "file:///m/%C3%A9.mp3");
    }

    #[test]
    fn refuses_relative_paths() {
        assert!(file_uri(Path::new("rel/x.mp3")).is_none());
    }
}
