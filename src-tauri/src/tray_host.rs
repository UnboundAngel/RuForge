//! Whether something on this desktop actually shows tray icons. Linux has no tray of its own:
//! the icon needs a StatusNotifier host (KDE, or GNOME with the AppIndicator extension), and
//! hiding the window with no host leaves it unreachable. Windows and macOS always have one.

#[cfg(any(target_os = "linux", test))]
const WATCHER_NAME: &str = "org.kde.StatusNotifierWatcher";

/// True when a NameOwnerChanged signal says the watcher just lost its owner.
#[cfg(any(target_os = "linux", test))]
fn watcher_lost(name: &str, has_new_owner: bool) -> bool {
    name == WATCHER_NAME && !has_new_owner
}

#[cfg(target_os = "linux")]
fn watcher_owned() -> bool {
    use zbus::names::BusName;
    let Ok(conn) = zbus::blocking::Connection::session() else {
        return false;
    };
    let Ok(proxy) = zbus::blocking::fdo::DBusProxy::new(&conn) else {
        return false;
    };
    let Ok(name) = BusName::try_from(WATCHER_NAME) else {
        return false;
    };
    if !proxy.name_has_owner(name).unwrap_or(false) {
        return false;
    }
    // A watcher with no host behind it (a shell that dropped its panel) shows nothing.
    zbus::blocking::Proxy::new(
        &conn,
        WATCHER_NAME,
        "/StatusNotifierWatcher",
        "org.kde.StatusNotifierWatcher",
    )
    .and_then(|p| p.get_property::<bool>("IsStatusNotifierHostRegistered"))
    .unwrap_or(false)
}

/// Asks the session bus, never the desktop name: the extension can be missing on GNOME and
/// present on anything else.
pub fn available() -> bool {
    #[cfg(target_os = "linux")]
    {
        watcher_owned()
    }
    #[cfg(not(target_os = "linux"))]
    {
        true
    }
}

#[tauri::command]
pub async fn tray_host_available() -> bool {
    tauri::async_runtime::spawn_blocking(available)
        .await
        .unwrap_or(false)
}

/// Brings the window back when the tray host goes away while it is hidden, so it cannot be
/// stranded with no way to reach it.
#[cfg(target_os = "linux")]
pub fn watch_for_host_loss(app: tauri::AppHandle) {
    let spawned = std::thread::Builder::new()
        .name("ruforge-tray-host-watch".into())
        .spawn(move || {
            if let Err(e) = tauri::async_runtime::block_on(watch(&app)) {
                log::warn!("[ruforge-tray] host watch stopped: {e}");
            }
        });
    if let Err(e) = spawned {
        log::warn!("[ruforge-tray] host watch not started: {e}");
    }
}

#[cfg(target_os = "linux")]
async fn watch(app: &tauri::AppHandle) -> zbus::Result<()> {
    use futures_util::StreamExt;
    use tauri::Manager;

    let conn = zbus::Connection::session().await?;
    let proxy = zbus::fdo::DBusProxy::new(&conn).await?;
    let mut changes = proxy.receive_name_owner_changed().await?;
    while let Some(signal) = changes.next().await {
        let Ok(args) = signal.args() else { continue };
        if !watcher_lost(args.name().as_str(), args.new_owner().is_some()) {
            continue;
        }
        let hidden = app
            .get_webview_window("main")
            .is_some_and(|w| !w.is_visible().unwrap_or(true));
        if hidden {
            crate::focus_protocol::request_show_main(app);
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::watcher_lost;

    #[test]
    fn lost_only_for_the_watcher_without_a_new_owner() {
        assert!(watcher_lost("org.kde.StatusNotifierWatcher", false));
        assert!(!watcher_lost("org.kde.StatusNotifierWatcher", true));
        assert!(!watcher_lost("org.mpris.MediaPlayer2.ruforge", false));
    }
}
