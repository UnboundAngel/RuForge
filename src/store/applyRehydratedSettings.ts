import { invoke } from "@tauri-apps/api/core";

import { mirrorAutostart } from "../lib/autostart";
import { hydrateLibraryFromRust, libraryConfigToStoreFields } from "../lib/libraryConfig";
import type { RuforgeStore } from "./ruforgeStoreTypes";
import { DEFAULT_SETTINGS, clampMaxConcurrentDownloads, type RuforgeSettings } from "./types";

type Store = {
  getState(): RuforgeStore;
  setState(partial: Partial<RuforgeStore>): void;
};

let focusMirrorBound = false;

function syncAutostart(store: Store): void {
  mirrorAutostart(store).catch((e) => console.error("Autostart sync failed:", e));
}

/** Pushes persisted prefs to Rust (tray, autostart), which start from their own defaults every launch. */
export function applyRehydratedSettings(settings: RuforgeSettings, store: Store): void {
  const mc = clampMaxConcurrentDownloads(settings.maxConcurrentDownloads);
  store.setState({
    maxConcurrentDownloads: mc,
    settings: {
      ...DEFAULT_SETTINGS,
      ...settings,
      maxConcurrentDownloads: mc,
      autoDownloadPlayingSongs: settings.autoDownloadPlayingSongs !== false,
    },
  });
  // Task Manager can flip startup while RuForge is open; focus is when the user comes back to look.
  if (!focusMirrorBound && typeof window !== "undefined") {
    focusMirrorBound = true;
    window.addEventListener("focus", () => syncAutostart(store));
  }
  void (async () => {
    try {
      await invoke("update_tray_config", { minimize: settings.minimizeToTray });
    } catch (e) {
      console.error("Tray config sync failed:", e);
    }
    syncAutostart(store);
    try {
      store.setState(libraryConfigToStoreFields(await hydrateLibraryFromRust()));
    } catch (e) {
      console.error("Library config hydrate failed:", e);
    }
  })();
}
