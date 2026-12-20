import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useRuforgeStore, type ActiveTab } from "@/store/ruforgeStore";
import type { NavMode } from "@/store/types";
import { debugLog } from "@/debug/debugLog";
import { loadCandidateLogo } from "@/lib/appLogo";
import { syncRuforgeAccentCss, syncRuforgeDensity, syncRuforgeVideoPalette } from "@/accentCss";
import { hydratePlatformDefaultPaths } from "@/platformPaths";

/** Pushes persisted settings and paths out to CSS, the backend and the download queue. */
export function useAppSettingsSync(activeTab: ActiveTab, downloaderOpen: boolean, navMode: NavMode) {
  const settings = useRuforgeStore((s) => s.settings);
  const saveToInternal = useRuforgeStore((s) => s.saveToInternal);
  const outputDir = useRuforgeStore((s) => s.outputDir);
  const refreshStorageStats = useRuforgeStore((s) => s.refreshStorageStats);
  const restoreDownloadQueueFromSessionIfEmpty = useRuforgeStore(
    (s) => s.restoreDownloadQueueFromSessionIfEmpty,
  );

  /** DownloaderView unmounts when the overlay closes; restore session queue if memory was cleared. */
  useEffect(() => {
    restoreDownloadQueueFromSessionIfEmpty();
  }, [activeTab, downloaderOpen, restoreDownloadQueueFromSessionIfEmpty]);

  // Only seeds the module defaults. The saved folder is Rust's, which repairs a Windows-shaped one
  // on load; this used to read a localStorage key nothing writes any more, so on Linux it reset a
  // chosen Download Path to ~/Downloads on every launch.
  useEffect(() => {
    hydratePlatformDefaultPaths().catch((e) =>
      debugLog("app.platform", "warn", "platform path hydrate failed", e),
    );
  }, []);

  useEffect(() => {
    const enabled = useRuforgeStore.getState().settings.debugLogEnabledCategories;
    void invoke("sync_debug_log_categories", { enabled }).catch(() => {});
  }, []);

  // Rust rereads the candidate file when this turns on, then the in-app logo follows it.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const on = settings.candidateAppIcon === true;
    void invoke("set_candidate_app_icon", { enabled: on })
      .then(() => {
        if (on) loadCandidateLogo();
      })
      .catch(() => {});
  }, [settings.candidateAppIcon]);

  useEffect(() => {
    syncRuforgeAccentCss(typeof settings.accentColor === "string" ? settings.accentColor : "#EDCF9B");
  }, [settings.accentColor]);

  useEffect(() => {
    syncRuforgeVideoPalette(navMode === "default" && settings.legacyVideoColors === true);
  }, [navMode, settings.legacyVideoColors]);

  useEffect(() => {
    syncRuforgeDensity(settings.appDensity === "compact");
  }, [settings.appDensity]);

  useEffect(() => {
    if (!saveToInternal) return;
    void refreshStorageStats();
  }, [refreshStorageStats, outputDir, saveToInternal]);
}
