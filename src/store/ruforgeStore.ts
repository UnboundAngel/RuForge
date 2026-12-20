import { create } from "zustand";
import { persist } from "zustand/middleware";
import { invoke } from "@tauri-apps/api/core";
import { relaunch } from "@tauri-apps/plugin-process";
import { sanitizeVideoInfo } from "../components/downloader/downloaderFormat";
import { applyRehydratedSettings } from "./applyRehydratedSettings";
import { setAutostart } from "../lib/autostart";
import {
  isDirInLibraryScanList,
  libraryConfigToStoreFields,
  normalizeScanDirKey,
  type LibraryConfig,
} from "../lib/libraryConfig";
import { isBrowseTab } from "@games";
import {
  DEFAULT_OUTPUT_DIR,
  DEFAULT_SETTINGS,
  RUFORGE_INTERNAL_DIR,
  clampMaxConcurrentDownloads,
  readInitialPathsFromLs,
  nextNavMode,
  type RuforgeSettings,
} from "./types";
import { hydrateYoutubeProfileSession } from "../lib/youtubeProfileSession";
import { createRuforgePersistStorage, type RuforgePersistedSubset } from "./ruforgePersistStorage";
import { keepAcrossHmr } from "./keepAcrossHmr";
import { loadInitialDownloadQueueState } from "../downloadQueuePersist";
import { createDownloadQueueSlice } from "./downloadQueueSlice";
import { expireDiskProbes } from "./downloadQueue/storageGate";
import { bumpCounter } from "../lib/activityLog";
import type { RuforgeStore } from "./ruforgeStoreTypes";
import { createGallerySlice, tryFlushDeferredScrubBackfill } from "./gallerySlice";
import { createPlaybackSlice } from "./playbackSlice";
import { createPopOutSlice } from "./popOutSlice";
import { createVirtualPlaylistSlice } from "./virtualPlaylistSlice";

export type {
  ActiveTab,
  BrowseTab,
  GalleryFilter,
  MusicDetail,
  MusicView,
  NavMode,
  RuforgeSettings,
  SettingsTab,
  YouTubeExplorerProfile,
} from "./types";
export { RUFORGE_INTERNAL_DIR } from "./types";

/** Pending `notify` auto-dismiss timers, keyed by notification id. */
const notificationDismissTimers = new Map<number, ReturnType<typeof setTimeout>>();

function forgetNotificationDismissTimer(id: number): void {
  const handle = notificationDismissTimers.get(id);
  if (handle !== undefined) {
    clearTimeout(handle);
    notificationDismissTimers.delete(id);
  }
}

/** Clears all pending auto-dismiss timers (e.g. window unload, Vite HMR module dispose). */
export function clearRuforgeNotificationDismissTimers(): void {
  for (const handle of notificationDismissTimers.values()) {
    clearTimeout(handle);
  }
  notificationDismissTimers.clear();
}

/** WebKit reads hardware acceleration at startup, so applying it takes a relaunch. */
async function saveHardwareAcceleration(on: unknown, notify: (message: string) => void): Promise<void> {
  try {
    await invoke("set_hardware_acceleration_pref", { hardwareAcceleration: on });
    // A dev build relaunched outside `tauri dev` runs orphaned with a dead stderr pipe, so its
    // first panic or Rust log line aborts it with no trace. Dev restarts from the terminal instead.
    if (import.meta.env.DEV) notify("Restart RuForge Dev to apply hardware acceleration");
    else await relaunch();
  } catch (e) {
    console.error("Failed to update hardware acceleration preference:", e);
  }
}

const pathsInit = readInitialPathsFromLs();
const initialDownloadQueue = loadInitialDownloadQueueState();

export const useRuforgeStore = keepAcrossHmr(import.meta.hot, () => create<RuforgeStore>()(
  persist(
    (set, get, store) => ({
      ...createDownloadQueueSlice(set, get, store),
      downloadJobs: initialDownloadQueue.downloadJobs,
      focusedJobId: initialDownloadQueue.focusedJobId,
      ...createGallerySlice(set, get, store),
      ...createPlaybackSlice(set, get, store),
      ...createPopOutSlice(set, get, store),
      ...createVirtualPlaylistSlice(set, get, store),

      settings: DEFAULT_SETTINGS,
      outputDir: DEFAULT_OUTPUT_DIR,
      saveToInternal: true,
      internalVault: RUFORGE_INTERNAL_DIR,
      libraryScanDirs: [],
      isSidebarExpanded: pathsInit.isSidebarExpanded,
      navMode: pathsInit.navMode,
      musicView: "home",
      musicDetail: null,
      storageStats: null,

      activeTab: "media",
      browseTab: "media",
      settingsOpen: false,
      downloaderOpen: false,
      settingsTab: "general",
      galleryFilter: "all",
      galleryScrollChrome: 0,
      selectedPlaylist: null,
      isSearchExpanded: false,
      searchValue: "",
      lastExplorerUrl: "https://www.youtube.com",
      explorerNavTarget: null,
      explorerGameScope: null,
      ...(() => {
        const hydrated = hydrateYoutubeProfileSession();
        return {
          youtubeSessionStatus: hydrated.status,
          youtubeExplorerProfile: hydrated.profile,
        };
      })(),

      notifications: [],

      url: "",
      urlSourceHint: null,
      downloaderDuplicateDialogOpen: false,
      downloaderStartArmed: false,
      metadataLoading: false,
      downloading: false,
      progress: null,
      videoInfo: null,
      videoInfoUrl: null,
      videoInfoPreferredQuality: null,
      metadataError: null,
      isFocused: false,

      cleanupModalOpen: false,

      exportPanelOpen: false,
      exportPanelPreset: null,
      exportInFlight: false,
      exportProgress: null,
      exportOutcome: null,

      bumpSponsorBlockStat: (cat, field) => {
        set((s) => {
          const cur = s.settings.sponsorBlockCategoryStats[cat] ?? {
            appearances: 0,
            manualSkips: 0,
            undoSignals: 0,
          };
          return {
            settings: {
              ...s.settings,
              sponsorBlockCategoryStats: {
                ...s.settings.sponsorBlockCategoryStats,
                [cat]: { ...cur, [field]: cur[field] + 1 },
              },
            },
          };
        });
      },

      updateSetting: async (key, value) => {
        const resolvedValue =
          key === "maxConcurrentDownloads"
            ? clampMaxConcurrentDownloads(value)
            : value;

        set((s) => ({
          settings: {
            ...s.settings,
            [key]: resolvedValue as RuforgeSettings[typeof key],
          },
          ...(key === "maxConcurrentDownloads"
            ? { maxConcurrentDownloads: resolvedValue as number }
            : {}),
        }));

        if (key === "maxConcurrentDownloads") {
          get().pumpDownloadQueue();
        }

        if (
          key === "downloadSubtitles" ||
          key === "downloadSubtitleLangs" ||
          key === "autoDownloadScrubberPreviews"
        ) {
          get().syncQueuedJobMediaOptionsFromSettings();
        }

        if (key === "minimizeToTray") {
          await invoke("update_tray_config", { minimize: resolvedValue });
        }

        if (key === "launchAtStartup") {
          try {
            await setAutostart(resolvedValue as boolean);
          } catch (e) {
            console.error("Failed to update autostart:", e);
          }
        }

        if (key === "hardwareAcceleration") await saveHardwareAcceleration(resolvedValue, get().notify);

        // Rust reads the gate from disk on every check and stops the companion here, so this needs no relaunch.
        if (key === "showDebuggingSettings") {
          try {
            await invoke("set_show_debugging_settings_pref", {
              showDebuggingSettings: resolvedValue === true,
            });
          } catch (e) {
            console.error("Failed to update dev gate preference:", e);
          }
        }

        if (key === "debugLogEnabledCategories") {
          try {
            await invoke("sync_debug_log_categories", {
              enabled: resolvedValue,
            });
          } catch (e) {
            console.error("Failed to sync debug log categories:", e);
          }
        }
      },

      mergeHardwareAccelerationFromBackend: (hw) => {
        const { settings } = get();
        if (settings.hardwareAcceleration === hw) return;
        set({ settings: { ...settings, hardwareAcceleration: hw } });
      },

      mergeShowDebuggingSettingsFromBackend: (showDebugging) => {
        const { settings } = get();
        if (settings.showDebuggingSettings === showDebugging) return;
        set({ settings: { ...settings, showDebuggingSettings: showDebugging } });
      },

      setOutputDir: (dir) => {
        void (async () => {
          try {
            const cfg = await invoke<LibraryConfig>("library_set_config", {
              patch: { outputDir: dir },
            });
            set(libraryConfigToStoreFields(cfg));
          } catch (e) {
            console.error(e);
            get().notify("Failed to update download path.");
          }
        })();
      },

      addLibraryScanDir: (dir) => {
        const trimmed = dir.trim();
        if (!trimmed) return;
        const { internalVault, libraryScanDirs } = get();
        if (
          isDirInLibraryScanList(trimmed, {
            internalVault,
            extraScanDirs: libraryScanDirs,
          })
        ) {
          return;
        }
        const next = [...libraryScanDirs, trimmed];
        void (async () => {
          try {
            const cfg = await invoke<LibraryConfig>("library_set_config", {
              patch: { extraScanDirs: next },
            });
            set(libraryConfigToStoreFields(cfg));
            void get().fetchEntries({ manageLoadingStart: false });
          } catch (e) {
            console.error(e);
            get().notify("Failed to add library scan folder.");
          }
        })();
      },

      removeLibraryScanDir: (dir) => {
        const key = normalizeScanDirKey(dir);
        const next = get().libraryScanDirs.filter((d) => normalizeScanDirKey(d) !== key);
        void (async () => {
          try {
            const cfg = await invoke<LibraryConfig>("library_set_config", {
              patch: { extraScanDirs: next },
            });
            set(libraryConfigToStoreFields(cfg));
            void get().fetchEntries({ manageLoadingStart: false });
          } catch (e) {
            console.error(e);
            get().notify("Failed to remove library scan folder.");
          }
        })();
      },

      handleSetSaveToInternal: (val) => {
        void (async () => {
          try {
            const cfg = await invoke<LibraryConfig>("library_set_config", {
              patch: { saveToInternal: val },
            });
            set(libraryConfigToStoreFields(cfg));
          } catch (e) {
            console.error(e);
            get().notify("Failed to update storage target.");
          }
        })();
      },

      toggleSidebar: () => {
        set((s) => {
          const next = !s.isSidebarExpanded;
          localStorage.setItem("ruforge-sidebar-expanded", next.toString());
          return { isSidebarExpanded: next };
        });
      },

      setSidebarCollapsedByResize: () => {
        set({ isSidebarExpanded: false });
      },

      cycleNavMode: () => {
        set((s) => {
          const next = nextNavMode(s.navMode);
          localStorage.setItem("ruforge-nav-mode", next);
          return { navMode: next, musicDetail: null };
        });
      },

      setNavMode: (mode) => {
        localStorage.setItem("ruforge-nav-mode", mode);
        set({ navMode: mode, musicDetail: null });
      },

      setMusicView: (view) => set({ musicView: view, musicDetail: null }),
      openMusicArtist: (key) => set({ musicDetail: { kind: "artist", key } }),
      openMusicAlbum: (artistKey, key) => set({ musicDetail: { kind: "album", artistKey, key } }),
      openMusicSong: (path) => set({ musicDetail: { kind: "song", path } }),
      openMusicLiked: (opts) => set({ musicDetail: { kind: "liked", backTo: opts?.backTo } }),
      openMusicPlaylist: (id) => set({ musicDetail: { kind: "playlist", id } }),
      openProfilePage: () => {
        localStorage.setItem("ruforge-nav-mode", "music");
        set({
          navMode: "music",
          musicView: "home",
          musicDetail: { kind: "profile" },
        });
      },
      openMusicStats: (opts) => set({
        musicDetail: { kind: "stats", backTo: opts?.backTo },
      }),
      closeMusicDetail: () => set({ musicDetail: null }),

      refreshStorageStats: async () => {
        const { saveToInternal, outputDir, internalVault } = get();
        try {
          const dir = saveToInternal ? internalVault : outputDir;
          const stats = await invoke<{ total_bytes: number; file_count: number }>("get_storage_stats", { dir });
          set({ storageStats: stats });
          // New totals (after a finish or cleanup) may lift storage blocks on queued rows.
          if (get().downloadJobs.some((j) => j.storageBlock)) {
            expireDiskProbes();
            get().pumpDownloadQueue();
          }
        } catch (e) {
          console.error("Failed to get storage stats", e);
        }
      },

      openAuthorizeCleanupModal: async () => {
        const { saveToInternal, fetchEntries } = get();
        if (!saveToInternal) return;
        bumpCounter("feature:cleanup");
        // Open first; never block the click on a cold gallery scan.
        set({ cleanupModalOpen: true });
        if (get().entries.length === 0) {
          void fetchEntries({
            manageLoadingStart: true,
            skipPosterBackfill: true,
            skipScrubBackfill: true,
          });
        }
        void get().refreshStorageStats();
      },

      closeAuthorizeCleanupModal: () => set({ cleanupModalOpen: false }),

      openExportPanel: (preset) => {
        const { exportInFlight } = get();
        if (exportInFlight) {
          set({ exportPanelOpen: true, exportPanelPreset: preset });
          return;
        }
        set({
          exportPanelOpen: true,
          exportPanelPreset: preset,
          exportOutcome: null,
          exportProgress: null,
        });
      },
      closeExportPanel: () => set({ exportPanelOpen: false }),
      setExportInFlight: (exportInFlight) => set({ exportInFlight }),
      setExportProgress: (exportProgress) => set({ exportProgress }),
      setExportOutcome: (exportOutcome) => set({ exportOutcome }),
      resetExportOutcome: () => set({ exportOutcome: null, exportProgress: null }),

      setActiveTab: (tab) => {
        if (tab === "settings") {
          set({ settingsOpen: true, downloaderOpen: false });
          return;
        }
        if (tab === "downloader") {
          set({ downloaderOpen: true, settingsOpen: false });
          return;
        }
        set({
          activeTab: tab,
          settingsOpen: false,
          downloaderOpen: false,
          ...(tab !== "media" ? { galleryScrollChrome: 0 } : {}),
          ...(isBrowseTab(tab) ? { browseTab: tab } : {}),
        });
        if (tab !== "player") tryFlushDeferredScrubBackfill(get);
      },
      openSettings: () => set({ settingsOpen: true, downloaderOpen: false }),
      closeSettings: () => set({ settingsOpen: false }),
      openDownloader: () => set({ downloaderOpen: true, settingsOpen: false }),
      closeDownloader: () => set({ downloaderOpen: false }),
      setSettingsTab: (tab) => set({ settingsTab: tab }),
      setGalleryFilter: (f) => set({ galleryFilter: f, galleryScrollChrome: 0 }),
      setGalleryScrollChrome: (n) => {
        const next = Math.min(1, Math.max(0, n));
        if (get().galleryScrollChrome === next) return;
        set({ galleryScrollChrome: next });
      },
      setSelectedPlaylist: (p) => set({ selectedPlaylist: p }),

      setIsSearchExpanded: (v) =>
        set((s) => ({
          isSearchExpanded: typeof v === "function" ? v(s.isSearchExpanded) : v,
        })),
      setSearchValue: (v) => set({ searchValue: v }),
      setLastExplorerUrl: (url) => set({ lastExplorerUrl: url }),
      setExplorerNavTarget: (url) => set({ explorerNavTarget: url }),
      setExplorerGameScope: (scope) => set({ explorerGameScope: scope }),
      setYoutubeProfileSession: (session) =>
        set({
          youtubeSessionStatus: session.status,
          youtubeExplorerProfile: session.profile,
        }),

      notify: (message, type = "info", action) => {
        const id = Date.now() + Math.floor(Math.random() * 1000);
        set((s) => ({ notifications: [...s.notifications, { id, message, type, action }] }));
        if (type === "info" || type === "warning") {
          // Long enough to reach an Undo without the pill vanishing under the cursor.
          const handle = setTimeout(() => {
            get().dismissNotification(id);
          }, action ? 6000 : 4000);
          notificationDismissTimers.set(id, handle);
        } else if (type === "error") {
          const handle = setTimeout(() => {
            get().dismissNotification(id);
          }, 10000);
          notificationDismissTimers.set(id, handle);
        }
        return id;
      },

      updateNotification: (id, message) =>
        set((s) => ({
          notifications: s.notifications.map((n) => (n.id === id ? { ...n, message } : n)),
        })),

      dismissNotification: (id) => {
        forgetNotificationDismissTimer(id);
        set((s) => ({
          notifications: s.notifications.filter((n) => n.id !== id),
        }));
      },

      setDownloaderUrl: (url) => set({ url }),
      setDownloaderUrlSourceHint: (urlSourceHint) => set({ urlSourceHint }),
      setDownloaderDuplicateDialogOpen: (downloaderDuplicateDialogOpen) =>
        set({ downloaderDuplicateDialogOpen }),
      setDownloaderStartArmed: (downloaderStartArmed) => set({ downloaderStartArmed }),
      setDownloaderMetadataLoading: (metadataLoading) => set({ metadataLoading }),
      setDownloading: (downloading) => set({ downloading }),
      setDownloadProgress: (progress) => set({ progress }),
      setVideoInfo: (videoInfo, meta) =>
        set((state) => ({
          videoInfo: videoInfo === null ? null : sanitizeVideoInfo(videoInfo),
          videoInfoUrl:
            videoInfo === null
              ? null
              : meta?.sourceUrl !== undefined
                ? meta.sourceUrl.trim() || null
                : state.videoInfoUrl,
          videoInfoPreferredQuality:
            videoInfo === null
              ? null
              : meta?.preferredQuality !== undefined
                ? meta.preferredQuality
                : state.videoInfoPreferredQuality,
        })),
      setMetadataError: (metadataError) => set({ metadataError }),
      setDownloaderUrlFocused: (isFocused) => set({ isFocused }),
      resetDownloader: () =>
        set({
          url: "",
          urlSourceHint: null,
          downloaderDuplicateDialogOpen: false,
          metadataLoading: false,
          downloading: false,
          progress: null,
          videoInfo: null,
          videoInfoUrl: null,
          videoInfoPreferredQuality: null,
          metadataError: null,
          isFocused: false,
          focusedJobId: null,
        }),
    }),
    {
      name: "ruforge-main",
      storage: createRuforgePersistStorage(),
      partialize: (s): RuforgePersistedSubset => ({
        settings: s.settings,
      }),
      /** Must match `version` returned from `getItem` in `createRuforgePersistStorage` (both 0). */
      version: 0,
      // Sync `getItem` hydrates inside `create()`, before `useRuforgeStore` is assigned. Touching
      // it here directly threw (swallowed by persist), so Rust kept its tray default of on.
      onRehydrateStorage: () => (state, error) => {
        if (error || !state) return;
        queueMicrotask(() => applyRehydratedSettings(state.settings, useRuforgeStore));
      },
    },
  ),
));
