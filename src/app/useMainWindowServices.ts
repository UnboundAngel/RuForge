import { useEffect } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { startMusicPlaylistsFileSync } from "@/musicPlaylistsFileSync";
import { startLibraryTags } from "@/lib/libraryTagSync";
import { handleAutoReady, handleNewUploads } from "@/watchlist/watchlistAlerts";
import { startWatchlistSync } from "@/watchlist/watchlistSync";
import { startNotificationCenter } from "@/notifications/recordNotification";
import { startStatsMilestoneHost } from "@/lib/statsMilestonesHost";
import { startSecurityTripwires } from "@/lib/securityTripwires";
import { startCliImportListener } from "@/playlistImport/cliImport";
import { isNotifyOverlayDocument } from "@/lib/notifyOverlayEvents";
import { setMainWindowFocused } from "@/appWindowFocus";
import { wireScrubSpriteGalleryIndicators } from "@/scrubSpriteGallerySync";
import { wireCompanionProgressSync } from "@/lib/companionProgressSync";
import { setupTaskbarTransportBridge } from "@/lib/taskbarTransportSync";
import { setupMediaSessionTransport } from "@/lib/mediaSessionTransport";
import { setupDiscordPresenceTransport } from "@/lib/discordPresenceTransport";
import {
  beginAppActivitySession,
  endAppActivitySession,
  noteAppActivityFocus,
  noteAppActivityInput,
  tickAppActivityIdle,
} from "@/lib/appActivitySession";

/** Background syncs and transports that only the main window runs (mini windows share localStorage). */
export function useMainWindowServices() {
  useEffect(() => {
    // One writer: mini windows share localStorage but never touch the app-data file.
    let label = "";
    try {
      label = getCurrentWindow().label;
    } catch {
      return;
    }
    if (label !== "main") return;
    void startMusicPlaylistsFileSync(() => useRuforgeStore.getState().refreshVirtualPlaylists());
    void startLibraryTags();
  }, []);

  useEffect(() => {
    // Mini windows run these hooks too; a second listener there would double-enqueue auto-downloads.
    let label = "";
    try {
      label = getCurrentWindow().label;
    } catch {
      return;
    }
    if (label !== "main" || isNotifyOverlayDocument()) return;
    let stop: (() => void) | null = null;
    let cancelled = false;
    void startWatchlistSync({
      onNewUploads: (u) => void handleNewUploads(u).catch((e) => console.error("watchlist alerts failed", e)),
      onAutoReady: (u) => void handleAutoReady(u).catch((e) => console.error("watchlist auto-ready failed", e)),
    }).then((un) => {
      if (cancelled) un();
      else stop = un;
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  useEffect(() => {
    // Mini shares localStorage; only main may load or write the notification feed or take terminal imports.
    let label = "";
    try {
      label = getCurrentWindow().label;
    } catch {
      return;
    }
    if (label !== "main" || isNotifyOverlayDocument()) return;
    const stops: (() => void)[] = [];
    let cancelled = false;
    for (const start of [startNotificationCenter, startSecurityTripwires, startStatsMilestoneHost, startCliImportListener]) {
      void start().then((un) => {
        if (cancelled) un();
        else stops.push(un);
      });
    }
    return () => {
      cancelled = true;
      for (const stop of stops) stop();
    };
  }, []);

  // Foreground state for in-app vs overlay notifications (main window only).
  useEffect(() => {
    const win = getCurrentWindow();
    if (win.label !== "main") return;

    let disposed = false;
    const sync = (focused: boolean) => {
      if (!disposed) setMainWindowFocused(focused);
    };

    void win.isFocused().then((f) => sync(f));

    const onVis = () => {
      if (document.visibilityState === "hidden") sync(false);
      else void win.isFocused().then(sync);
    };
    document.addEventListener("visibilitychange", onVis);

    let unlistenFocus: (() => void) | undefined;
    void win.onFocusChanged(({ payload: focused }) => sync(focused)).then((u) => {
      if (disposed) u();
      else unlistenFocus = u;
    });

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVis);
      unlistenFocus?.();
    };
  }, []);

  // App activity session: one start per launch, one end on pagehide/quit.
  // activeMinutes still only counts focused + not idle (5 min); focus changes
  // pause/resume the slice but do not write new session rows (see plan event table).
  // Effect cleanup must not end the session: Strict Mode remounts and Vite HMR
  // would otherwise write a fake quit.
  useEffect(() => {
    try {
      if (getCurrentWindow().label !== "main") return;
    } catch {
      return;
    }

    beginAppActivitySession();
    const win = getCurrentWindow();
    void win.isFocused().then(noteAppActivityFocus);
    let unlisten: (() => void) | undefined;
    void win.onFocusChanged(({ payload }) => noteAppActivityFocus(payload)).then((u) => {
      unlisten = u;
    });
    const idleTick = window.setInterval(tickAppActivityIdle, 30_000);
    const onInput = () => noteAppActivityInput();
    window.addEventListener("pointerdown", onInput, true);
    window.addEventListener("keydown", onInput, true);
    window.addEventListener("mousemove", onInput, true);
    window.addEventListener("pagehide", endAppActivitySession);

    return () => {
      window.clearInterval(idleTick);
      unlisten?.();
      window.removeEventListener("pointerdown", onInput, true);
      window.removeEventListener("keydown", onInput, true);
      window.removeEventListener("mousemove", onInput, true);
      window.removeEventListener("pagehide", endAppActivitySession);
    };
  }, []);

  useEffect(() => setupTaskbarTransportBridge(), []);
  useEffect(() => setupMediaSessionTransport(), []);
  useEffect(() => setupDiscordPresenceTransport(), []);

  useEffect(() => wireScrubSpriteGalleryIndicators(), []);

  useEffect(() => wireCompanionProgressSync(), []);
}
