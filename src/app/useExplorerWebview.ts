import { useEffect, useRef, type RefObject } from "react";
import { useExplorerNav } from "./useExplorerNav";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow, LogicalPosition, LogicalSize } from "@tauri-apps/api/window";
import { Webview } from "@tauri-apps/api/webview";
import { appDataDir, join } from "@tauri-apps/api/path";
import { useRuforgeStore, type ActiveTab } from "@/store/ruforgeStore";
import type { NavMode } from "@/store/types";
import { explorerUserAgentOption } from "@/lib/explorerUserAgent";
import { useNativeSurfaceCovered } from "@/lib/nativeSurfaceCover";
import { isLinuxPlatform } from "@/platformPaths";
import { isTrustedExplorerUrl } from "@/lib/trustedMediaPath";
import { ensureNativeSurfaceOverlays } from "@/lib/tooltipOverlayHost";
import { onYoutubeAuthSurfaceEnter, onYoutubeAuthSurfaceLeave } from "@/lib/youtubeAuthSurface";
import { scheduleExplorerProfileProbeAfterShow } from "@/lib/youtubeProfileProbeRunner";
import {
  EXPLORER_PAUSE_MEDIA_SCRIPT,
  ensureEmbeddedExplorerWebview,
  explorerNavigateOrReloadScript,
  explorerSurfaceLabel,
  getEmbeddedExplorerWebview,
  placeLinuxExplorerSurface,
} from "@/explorerWebviewLifecycle";
import { keepSurface, releaseSurfaceWhenIdle, takeReleasedUrl } from "@/lib/idleSurfaceRelease";
import {
  createExplorerBoundsRafScheduler,
  explorerBoundsEqual,
  insetExplorerBoundsForRoundedWindow,
  readExplorerHostBounds,
  runExplorerLayoutTransitionFollowUp,
  type ExplorerBounds,
} from "@/explorerBoundsSync";

interface ExplorerWebviewParams {
  activeTab: ActiveTab;
  navMode: NavMode;
  navSurfacesReady: boolean;
  downloaderOpen: boolean;
  settingsOpen: boolean;
  shellBlocked: boolean;
  isMainMaximized: boolean;
  mainContentRef: RefObject<HTMLElement | null>;
}

/** A webview released while idle reopens where it was, unless something asked for another page. */
function explorerStartUrl(releasedUrl: string | null): string {
  const url = releasedUrl && (useRuforgeStore.getState().explorerNavTarget ?? releasedUrl);
  return url && isTrustedExplorerUrl(url) ? url : "https://www.youtube.com";
}

export function useExplorerWebview({
  activeTab,
  navMode,
  navSurfacesReady,
  downloaderOpen,
  settingsOpen,
  shellBlocked,
  isMainMaximized,
  mainContentRef,
}: ExplorerWebviewParams) {
  /** Fixed cutout to the right of the sidebar; webview bounds sync to this node. */
  const explorerWebviewHostRef = useRef<HTMLDivElement>(null);
  /** Windows: JS child webview handle. Linux: embedded via Rust + GTK overlay. */
  const explorerWebviewRef = useRef<Webview | null>(null);
  /** True while the Webview constructor IPC is in flight (tauri://created not yet received). */
  const explorerWebviewCreatingRef = useRef(false);
  // Known before the first sync: a rAF that ran before an async label lookup would take the JS
  // Webview path on Linux and pack an in-window child that shrinks main.
  const explorerLinuxEmbedRef = useRef(isLinuxPlatform());
  const explorerWebviewLabelRef = useRef(explorerSurfaceLabel());
  const prevActiveTabRef = useRef<ActiveTab>(activeTab);
  const prevExplorerTabRef = useRef(false);
  // Only the surface on screen is covered; Music being covered must not read as an Explorer leave.
  const explorerCovered =
    useNativeSurfaceCovered() && activeTab === "explorer" && navMode !== "music";
  /** One reload when entering Explorer; layout sync must not re-arm this. */
  const explorerReloadPendingRef = useRef(false);
  const explorerLastSyncedBoundsRef = useRef<ExplorerBounds | null>(null);
  const explorerScheduleSyncRef = useRef<(() => void) | null>(null);
  const lastExplorerUrl = useRuforgeStore((s) => s.lastExplorerUrl);
  const setLastExplorerUrl = useRuforgeStore((s) => s.setLastExplorerUrl);
  const lastExplorerUrlRef = useRef(lastExplorerUrl);
  lastExplorerUrlRef.current = lastExplorerUrl;

  // Manage Embedded Explorer Webview.
  // Deps: tab + overlays. Native explorer paints above DOM, so hide it while
  // the download or settings overlay is open.
  useEffect(() => {
    let active = true;
    const onExplorerTab = activeTab === "explorer" && navMode !== "music";
    const leftExplorerTab = prevExplorerTabRef.current && !onExplorerTab;
    prevExplorerTabRef.current = onExplorerTab;
    const explorerSurfaceActive =
      onExplorerTab &&
      navSurfacesReady &&
      !downloaderOpen &&
      !settingsOpen &&
      !shellBlocked &&
      !explorerCovered;
    const onExplorer = explorerSurfaceActive;
    const tabEnteringExplorer =
      prevActiveTabRef.current !== "explorer" && activeTab === "explorer";
    const tabLeavingExplorer =
      prevActiveTabRef.current === "explorer" && activeTab !== "explorer";
    prevActiveTabRef.current = activeTab;
    if (tabEnteringExplorer) {
      explorerReloadPendingRef.current = true;
      explorerLastSyncedBoundsRef.current = null;
      if (mainContentRef.current) {
        mainContentRef.current.scrollTop = 0;
      }
      onYoutubeAuthSurfaceEnter();
    }
    if (tabLeavingExplorer) {
      onYoutubeAuthSurfaceLeave();
    }
    // Settings or the downloader covering the tab is not a leave: releasing would lose a paused position.
    if (onExplorerTab) keepSurface(explorerWebviewLabelRef.current);
    else if (leftExplorerTab) {
      releaseSurfaceWhenIdle(explorerWebviewLabelRef.current, () => {
        explorerWebviewRef.current = null;
        explorerLastSyncedBoundsRef.current = null;
        explorerScheduleSyncRef.current?.();
      });
    }
    if (!onExplorer) {
      explorerReloadPendingRef.current = false;
      explorerLastSyncedBoundsRef.current = null;
    }

    const pauseExplorerMedia = async () => {
      try {
        await invoke("eval_in_webview", {
          label: explorerWebviewLabelRef.current,
          script: EXPLORER_PAUSE_MEDIA_SCRIPT,
        });
      } catch {
        /* webview not mounted */
      }
    };

    const explorerEnterTarget = () => {
      const url = (useRuforgeStore.getState().explorerNavTarget ?? lastExplorerUrlRef.current).trim();
      return isTrustedExplorerUrl(url) ? url : "https://www.youtube.com";
    };

    const clearExplorerNavTarget = () => {
      const { explorerNavTarget, setExplorerNavTarget } = useRuforgeStore.getState();
      if (explorerNavTarget) setExplorerNavTarget(null);
    };

    const reloadExplorerPage = async () => {
      try {
        await invoke("eval_in_webview", {
          label: explorerWebviewLabelRef.current,
          script: explorerNavigateOrReloadScript(explorerEnterTarget()),
        });
      } catch {
        /* webview still creating; it opens at lastExplorerUrl anyway */
      } finally {
        clearExplorerNavTarget();
      }
    };

    const maybeReloadExplorerOnEnter = async () => {
      if (!explorerReloadPendingRef.current) return;
      explorerReloadPendingRef.current = false;
      await reloadExplorerPage();
    };

    const placeLinuxExplorer = async (bounds: ExplorerBounds) => {
      const created = await placeLinuxExplorerSurface("explorer", bounds, explorerEnterTarget());
      // A new surface already opens at the target, so the enter reload would only load it twice.
      if (created) {
        explorerReloadPendingRef.current = false;
        clearExplorerNavTarget();
      }
      if (onExplorer) scheduleExplorerProfileProbeAfterShow("explorer-open");
    };

    const applyExplorerBounds = async (bounds: ExplorerBounds) => {
      const { x: finalX, y: finalY, width: finalW, height: finalH } = bounds;

      if (explorerLinuxEmbedRef.current) {
        await placeLinuxExplorer(bounds);
        return;
      }

      const appWindow = getCurrentWindow();
      if (!explorerWebviewRef.current) {
        if (explorerWebviewCreatingRef.current) return;
        explorerWebviewCreatingRef.current = true;

        try {
          const dataDir = await appDataDir();
          const explorerDataPath = await join(dataDir, "explorer-data");
          const extraBrowserArgs = await invoke<string | null>(
            "get_hardware_acceleration_browser_args",
          );

          const releasedUrl = takeReleasedUrl(explorerWebviewLabelRef.current);

          const webview = await ensureEmbeddedExplorerWebview({
            window: appWindow,
            label: explorerWebviewLabelRef.current,
            url: explorerStartUrl(releasedUrl),
            x: finalX,
            y: finalY,
            width: finalW,
            height: finalH,
            dataDirectory: explorerDataPath,
            ...explorerUserAgentOption(),
            additionalBrowserArgs: extraBrowserArgs,
          });

          explorerWebviewCreatingRef.current = false;
          if (!active) return;
          explorerWebviewRef.current = webview;
          ensureNativeSurfaceOverlays();
          if (releasedUrl) {
            explorerReloadPendingRef.current = false;
            clearExplorerNavTarget();
          }
          if (onExplorer) {
            void maybeReloadExplorerOnEnter();
            scheduleExplorerProfileProbeAfterShow("explorer-open");
          }
        } catch (e) {
          explorerWebviewCreatingRef.current = false;
          console.error("[RuForge] Explorer webview error", e);
          explorerScheduleSyncRef.current?.();
        }

        return;
      }

      const webview = explorerWebviewRef.current;
      await webview.show();
      await Promise.all([
        webview.setPosition(new LogicalPosition(finalX, finalY)),
        webview.setSize(new LogicalSize(finalW, finalH)),
      ]);
      if (onExplorer) {
        scheduleExplorerProfileProbeAfterShow("explorer-open");
      }
    };

    const syncWebview = async () => {
      if (!active) return;

      if (onExplorer) {
        const host = explorerWebviewHostRef.current;
        if (!host) return;

        const raw = readExplorerHostBounds(host);
        if (!raw) return;
        const bounds = insetExplorerBoundsForRoundedWindow(
          raw,
          host,
          !isMainMaximized,
        );

        if (
          explorerBoundsEqual(bounds, explorerLastSyncedBoundsRef.current)
        ) {
          return;
        }
        explorerLastSyncedBoundsRef.current = bounds;

        try {
          await applyExplorerBounds(bounds);
          await maybeReloadExplorerOnEnter();
        } catch (e: unknown) {
          explorerLastSyncedBoundsRef.current = null;
          console.error("[RuForge] Explorer bounds sync failed", e);
        }
        return;
      }

      // App UI over the page only hides it; pausing is for actually leaving the tab.
      if (leftExplorerTab) {
        await pauseExplorerMedia();
      }
      if (explorerLinuxEmbedRef.current) {
        try {
          await invoke("set_embedded_explorer_visible", { visible: false });
        } catch (e: unknown) {
          console.error("Explorer hide (linux) failed", e);
        }
      } else if (explorerWebviewRef.current) {
        try {
          await explorerWebviewRef.current.hide();
        } catch (e: unknown) {
          console.error("Webview hide failed", e);
        }
      }
    };

    const { schedule: scheduleSync, cancel: cancelScheduledSync } =
      createExplorerBoundsRafScheduler(() => {
        void syncWebview();
      });
    explorerScheduleSyncRef.current = scheduleSync;

    scheduleSync();

    window.addEventListener("resize", scheduleSync);

    let resizeObserver: ResizeObserver | undefined;
    const attachResizeObserver = () => {
      const el = explorerWebviewHostRef.current;
      if (!el || !onExplorer) return;
      resizeObserver?.disconnect();
      resizeObserver = new ResizeObserver(scheduleSync);
      resizeObserver.observe(el);
    };
    attachResizeObserver();
    const resizeObserverRaf = requestAnimationFrame(attachResizeObserver);

    let unlistenWindowResize: (() => void) | undefined;
    void getCurrentWindow()
      .onResized(scheduleSync)
      .then((unlisten) => {
        if (!active) {
          unlisten();
          return;
        }
        unlistenWindowResize = unlisten;
      });

    return () => {
      active = false;
      explorerWebviewCreatingRef.current = false;
      explorerScheduleSyncRef.current = null;
      cancelScheduledSync();
      window.removeEventListener("resize", scheduleSync);
      cancelAnimationFrame(resizeObserverRaf);
      resizeObserver?.disconnect();
      unlistenWindowResize?.();
    };
  }, [activeTab, navMode, navSurfacesReady, downloaderOpen, settingsOpen, shellBlocked, isMainMaximized, explorerCovered, mainContentRef]);

  useEffect(() => {
    if (activeTab !== "explorer") return;
    explorerLastSyncedBoundsRef.current = null;
    const schedule = explorerScheduleSyncRef.current;
    if (!schedule) return;
    schedule();
    runExplorerLayoutTransitionFollowUp(schedule);
  }, [activeTab]);

  // Explorer host lives outside AnimatePresence; re-sync once the cutout node commits.
  useEffect(() => {
    if (activeTab !== "explorer" || navMode === "music" || shellBlocked) return;
    let cancelled = false;
    let frames = 0;
    const tick = () => {
      if (cancelled) return;
      frames += 1;
      if (explorerWebviewHostRef.current) {
        explorerLastSyncedBoundsRef.current = null;
        explorerScheduleSyncRef.current?.();
        return;
      }
      if (frames < 90) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return () => {
      cancelled = true;
    };
  }, [activeTab, navMode, shellBlocked]);

  useEffect(() => {
    if (explorerLinuxEmbedRef.current) return;
    void getEmbeddedExplorerWebview(explorerWebviewLabelRef.current).then((webview) => {
      if (webview) explorerWebviewRef.current = webview;
    });
  }, []);

  const nav = useExplorerNav({
    activeTab,
    navMode,
    downloaderOpen,
    settingsOpen,
    shellBlocked,
    labelRef: explorerWebviewLabelRef,
    lastExplorerUrlRef,
    setLastExplorerUrl,
  });

  return { explorerWebviewHostRef, lastExplorerUrl, ...nav };
}
