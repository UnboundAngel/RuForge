import { useEffect, type MutableRefObject, type RefObject } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow, LogicalPosition, LogicalSize } from "@tauri-apps/api/window";
import { appDataDir, join } from "@tauri-apps/api/path";
import type { Webview } from "@tauri-apps/api/webview";
import {
  ensureEmbeddedExplorerWebview,
  EXPLORER_PAUSE_MEDIA_SCRIPT,
  hideLinuxExplorerSurface,
  placeLinuxExplorerSurface,
} from "@/explorerWebviewLifecycle";
import { isLinuxPlatform } from "@/platformPaths";
import {
  MUSIC_EXPLORE_INIT_SCRIPT,
  MUSIC_EXPLORE_NOW_PLAYING_INSTALL,
  MUSIC_EXPLORE_PROFILE_PROBE_SCRIPT,
  MUSIC_EXPLORE_WEBVIEW_LABEL,
} from "@/explorerProfileScript";
import { MUSIC_EXPLORE_PAGE_CONTEXT_INSTALL } from "@/explorerProfileScript/pageContextInstall";
import {
  readExplorerHostBounds,
  explorerBoundsEqual,
  insetExplorerBoundsForRoundedWindow,
  createExplorerBoundsRafScheduler,
  type ExplorerBounds,
} from "@/explorerBoundsSync";
import { explorerUserAgentOption } from "@/lib/explorerUserAgent";
import { keepSurface, releaseSurfaceWhenIdle, takeReleasedUrl, wasSurfaceReleased } from "@/lib/idleSurfaceRelease";
import { ensureNativeSurfaceOverlays } from "@/lib/tooltipOverlayHost";
import { debugLog } from "@/debug/debugLog";
import { logMusicExploreNavigation } from "./musicExploreNav";

const MUSIC_EXPLORE_URL = "https://music.youtube.com";

let liveSchedule: (() => void) | null = null;

/** An idle release cannot be cancelled once in flight, so a user who came back needs the page remade. */
export function resyncMusicExplore(): void {
  liveSchedule?.();
}

export type ExploreWebviewRefs = {
  webviewHostRef: RefObject<HTMLDivElement | null>;
  musicExploreWebviewRef: MutableRefObject<Webview | null>;
  musicExploreCreatingRef: MutableRefObject<boolean>;
  musicExploreLastBoundsRef: MutableRefObject<ExplorerBounds | null>;
  musicExploreScheduleRef: MutableRefObject<(() => void) | null>;
  musicExploreNavigatePendingRef: MutableRefObject<string | null>;
  injectMusicExploreBridgeRef: MutableRefObject<
    ((opts?: { includeInit?: boolean }) => Promise<void>) | null
  >;
  runPendingMusicExploreNavigateRef: MutableRefObject<() => Promise<void>>;
  prevExploreWebviewActiveRef: MutableRefObject<boolean>;
  nativeSurfacesCoveredRef: MutableRefObject<boolean>;
};

// Deps: exploreWebviewActive only. Layout churn schedules via musicExploreScheduleRef.
export function useMusicExploreWebviewSync(
  refs: ExploreWebviewRefs,
  exploreWebviewActive: boolean,
  isMainMaximized: boolean,
) {
  const {
    webviewHostRef,
    musicExploreWebviewRef,
    musicExploreCreatingRef,
    musicExploreLastBoundsRef,
    musicExploreScheduleRef,
    musicExploreNavigatePendingRef,
    injectMusicExploreBridgeRef,
    runPendingMusicExploreNavigateRef,
    prevExploreWebviewActiveRef,
    nativeSurfacesCoveredRef,
  } = refs;

  useEffect(() => {
    let active = true;
    const wasActive = prevExploreWebviewActiveRef.current;
    prevExploreWebviewActiveRef.current = exploreWebviewActive;

    const pauseMedia = async () => {
      if (!active) return;
      try {
        await invoke("eval_in_webview", {
          label: MUSIC_EXPLORE_WEBVIEW_LABEL,
          script: EXPLORER_PAUSE_MEDIA_SCRIPT,
        });
      } catch { /* not mounted */ }
    };

    const injectMusicExploreBridge = async (opts?: { includeInit?: boolean }) => {
      try {
        if (opts?.includeInit) {
          await invoke("eval_in_webview", {
            label: MUSIC_EXPLORE_WEBVIEW_LABEL,
            script: MUSIC_EXPLORE_INIT_SCRIPT,
          });
        }
        await invoke("eval_in_webview", {
          label: MUSIC_EXPLORE_WEBVIEW_LABEL,
          script: MUSIC_EXPLORE_PAGE_CONTEXT_INSTALL,
        });
        await invoke("eval_in_webview", {
          label: MUSIC_EXPLORE_WEBVIEW_LABEL,
          script: MUSIC_EXPLORE_NOW_PLAYING_INSTALL,
        });
        logMusicExploreNavigation("webview-bridge-injected", {
          label: MUSIC_EXPLORE_WEBVIEW_LABEL,
          includeInit: Boolean(opts?.includeInit),
        });
      } catch (e) {
        logMusicExploreNavigation("webview-bridge-inject-failed", {
          label: MUSIC_EXPLORE_WEBVIEW_LABEL,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    };
    injectMusicExploreBridgeRef.current = injectMusicExploreBridge;

    const injectNewMusicExploreScripts = async () => {
      try {
        await invoke("eval_in_webview", {
          label: MUSIC_EXPLORE_WEBVIEW_LABEL,
          script: MUSIC_EXPLORE_INIT_SCRIPT,
        });
        await invoke("eval_in_webview", {
          label: MUSIC_EXPLORE_WEBVIEW_LABEL,
          script: MUSIC_EXPLORE_PROFILE_PROBE_SCRIPT,
        });
        await injectMusicExploreBridge();
      } catch { /* bridge injected lazily */ }
    };

    const applyLinuxMusicExploreBounds = async (bounds: ExplorerBounds) => {
      const pendingStartUrl = musicExploreNavigatePendingRef.current;
      const created = await placeLinuxExplorerSurface(
        "music",
        bounds,
        pendingStartUrl ?? MUSIC_EXPLORE_URL,
      );
      if (!created || !active) return;
      if (pendingStartUrl) musicExploreNavigatePendingRef.current = null;
      await injectNewMusicExploreScripts();
    };

    const applyMusicExploreBounds = async (bounds: ExplorerBounds) => {
      if (isLinuxPlatform()) {
        await applyLinuxMusicExploreBounds(bounds);
        return;
      }
      if (!musicExploreWebviewRef.current) {
        if (musicExploreCreatingRef.current) return;
        musicExploreCreatingRef.current = true;
        try {
          const dataDir = await appDataDir();
          const explorerDataPath = await join(dataDir, "explorer-data");
          const extraBrowserArgs = await invoke<string | null>(
            "get_hardware_acceleration_browser_args",
          );
          const appWindow = getCurrentWindow();
          const pendingStartUrl = musicExploreNavigatePendingRef.current;
          const releasedUrl = takeReleasedUrl(MUSIC_EXPLORE_WEBVIEW_LABEL);
          const webview = await ensureEmbeddedExplorerWebview({
            window: appWindow,
            label: MUSIC_EXPLORE_WEBVIEW_LABEL,
            url: pendingStartUrl ?? releasedUrl ?? MUSIC_EXPLORE_URL,
            x: bounds.x,
            y: bounds.y,
            width: bounds.width,
            height: bounds.height,
            dataDirectory: explorerDataPath,
            ...explorerUserAgentOption(),
            additionalBrowserArgs: extraBrowserArgs,
          });
          if (!active) return;
          musicExploreWebviewRef.current = webview;
          ensureNativeSurfaceOverlays();
          if (pendingStartUrl) {
            musicExploreNavigatePendingRef.current = null;
          }
          await injectNewMusicExploreScripts();
        } catch (e) {
          musicExploreLastBoundsRef.current = null;
          debugLog("music.webview", "error", "Music explore webview error", e);
          musicExploreScheduleRef.current?.();
          return;
        } finally {
          musicExploreCreatingRef.current = false;
        }
      }

      const wv = musicExploreWebviewRef.current;
      if (!wv || !active) return;
      await wv.show();
      await Promise.all([
        wv.setPosition(new LogicalPosition(bounds.x, bounds.y)),
        wv.setSize(new LogicalSize(bounds.width, bounds.height)),
      ]);
    };

    const hideMusicExplore = async () => {
      musicExploreLastBoundsRef.current = null;
      if (wasActive && !nativeSurfacesCoveredRef.current) {
        await pauseMedia();
      }
      if (isLinuxPlatform()) {
        await hideLinuxExplorerSurface("music").catch(() => {});
        return;
      }
      await musicExploreWebviewRef.current?.hide().catch(() => {});
      if (wasActive && !nativeSurfacesCoveredRef.current && !wasSurfaceReleased(MUSIC_EXPLORE_WEBVIEW_LABEL)) {
        releaseSurfaceWhenIdle(MUSIC_EXPLORE_WEBVIEW_LABEL, resyncMusicExplore);
      }
    };

    const syncWebview = async () => {
      if (!active) return;

      if (!exploreWebviewActive) {
        await hideMusicExplore();
        return;
      }

      keepSurface(MUSIC_EXPLORE_WEBVIEW_LABEL);
      const host = webviewHostRef.current;
      if (!host) return;

      const raw = readExplorerHostBounds(host);
      if (!raw) return;
      const bounds = insetExplorerBoundsForRoundedWindow(
        raw,
        host,
        !isMainMaximized,
      );
      const pendingNavigate = musicExploreNavigatePendingRef.current;
      if (wasSurfaceReleased(MUSIC_EXPLORE_WEBVIEW_LABEL)) {
        musicExploreWebviewRef.current = null;
        musicExploreLastBoundsRef.current = null;
      }
      if (
        !pendingNavigate
        && explorerBoundsEqual(bounds, musicExploreLastBoundsRef.current)
      ) {
        return;
      }
      musicExploreLastBoundsRef.current = bounds;

      try {
        await applyMusicExploreBounds(bounds);
        if (musicExploreNavigatePendingRef.current) {
          await runPendingMusicExploreNavigateRef.current();
        }
      } catch (e) {
        musicExploreLastBoundsRef.current = null;
        debugLog("music.webview", "error", "Music explore bounds sync failed", e);
      }
    };

    const { schedule, cancel } = createExplorerBoundsRafScheduler(() => {
      void syncWebview();
    });
    musicExploreScheduleRef.current = schedule;
    liveSchedule = schedule;
    schedule();

    window.addEventListener("resize", schedule);

    let resizeObserver: ResizeObserver | undefined;
    const attachResizeObserver = () => {
      const el = webviewHostRef.current;
      if (!el || !exploreWebviewActive) return;
      resizeObserver?.disconnect();
      resizeObserver = new ResizeObserver(schedule);
      resizeObserver.observe(el);
    };
    attachResizeObserver();
    const resizeObserverRaf = requestAnimationFrame(attachResizeObserver);

    let unlistenWindowResize: (() => void) | undefined;
    void getCurrentWindow().onResized(schedule).then((unlisten) => {
      if (!active) {
        unlisten();
        return;
      }
      unlistenWindowResize = unlisten;
    });

    return () => {
      active = false;
      injectMusicExploreBridgeRef.current = null;
      musicExploreCreatingRef.current = false;
      musicExploreScheduleRef.current = null;
      liveSchedule = null;
      cancel();
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(resizeObserverRaf);
      resizeObserver?.disconnect();
      unlistenWindowResize?.();
    };
  }, [
    exploreWebviewActive,
    isMainMaximized,
    webviewHostRef,
    musicExploreWebviewRef,
    musicExploreCreatingRef,
    musicExploreLastBoundsRef,
    musicExploreScheduleRef,
    musicExploreNavigatePendingRef,
    injectMusicExploreBridgeRef,
    runPendingMusicExploreNavigateRef,
    prevExploreWebviewActiveRef,
    nativeSurfacesCoveredRef,
  ]);
}
