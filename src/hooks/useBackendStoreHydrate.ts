import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useRuforgeStore } from "../store/ruforgeStore";
import { hydrateLibraryFromRust, libraryConfigToStoreFields } from "../lib/libraryConfig";

/** Pulls the prefs and library config Rust owns into the store on boot, and refetches entries whenever Rust reports the library changed. */
export function useBackendStoreHydrate() {
  useEffect(() => {
    invoke<boolean>("get_hardware_acceleration_pref")
      .then((hw) => useRuforgeStore.getState().mergeHardwareAccelerationFromBackend(hw))
      .catch(() => {});
    invoke<boolean>("get_show_debugging_settings_pref")
      .then((show) => useRuforgeStore.getState().mergeShowDebuggingSettingsFromBackend(show))
      .catch(() => {});
    void hydrateLibraryFromRust()
      .then((cfg) => useRuforgeStore.setState(libraryConfigToStoreFields(cfg)))
      .catch((e) => console.error("Library config hydrate failed:", e));
  }, []);

  useEffect(() => {
    const unlisten = listen("library-changed", () => {
      void useRuforgeStore.getState().fetchEntries({
        manageLoadingStart: false,
        skipPosterBackfill: true,
        skipScrubBackfill: true,
        joinColdInFlight: true,
      });
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);
}
