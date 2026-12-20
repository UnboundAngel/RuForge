use std::cell::Cell;
use std::rc::Rc;
use std::time::{Duration, Instant};

use gtk::prelude::*;
use tauri::{AppHandle, Manager, Runtime};

use super::{uri_list, FileDropState, LINUX_DROP_ID};
use crate::commands::video_drag_out;

// The data request WebKit makes in its own drag-drop handler answers within a few frames.
const DATA_WINDOW: Duration = Duration::from_secs(3);

/// Watches the webview's GTK drag signals without consuming them, so WebKit still builds the DOM
/// drop event and in-app HTML5 drags are untouched. Only a drop whose data holds `file://` URIs
/// parks anything.
pub fn install<R: Runtime>(view: &webkit2gtk::WebView, app: AppHandle<R>) {
    let dropped_at: Rc<Cell<Option<Instant>>> = Rc::new(Cell::new(None));
    let marker = dropped_at.clone();
    view.connect_drag_drop(move |_, _, _, _, _| {
        marker.set(Some(Instant::now()));
        video_drag_out::over_app(true);
        false
    });
    // RuForge's own drag carried back over the page: the page takes it as an in-app drag again and
    // draws its own card, so GTK's drag icon steps aside until the drag leaves.
    view.connect_drag_motion(|_, _, _, _, _| {
        video_drag_out::over_app(true);
        false
    });
    view.connect_drag_leave(|_, _, _| video_drag_out::over_app(false));
    view.connect_drag_data_received(move |_, _, _, _, data, _, _| {
        // Motion also asks for data; only the answer to an actual drop counts.
        if !dropped_at.take().is_some_and(|t| t.elapsed() < DATA_WINDOW) {
            return;
        }
        // RuForge's own drag carried back in. The page drops the songs it already holds, so a parked
        // copy would only sit there until the next real drop's first poll picked up these files instead.
        if video_drag_out::dragging_out() {
            return;
        }
        let paths = uri_list::parse(&String::from_utf8_lossy(&data.data()));
        if !paths.is_empty() {
            app.state::<FileDropState>().park(LINUX_DROP_ID.to_string(), paths);
        }
    });
}
