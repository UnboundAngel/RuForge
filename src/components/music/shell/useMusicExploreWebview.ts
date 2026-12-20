import { useCallback, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Webview } from "@tauri-apps/api/webview";
import {
  explorerForceNavigateScript,
  getEmbeddedExplorerWebview,
  MUSIC_EXPLORE_RELOAD_IN_PLACE_SCRIPT,
} from "@/explorerWebviewLifecycle";
import { MUSIC_EXPLORE_WEBVIEW_LABEL } from "@/explorerProfileScript";
import { runExplorerLayoutTransitionFollowUp, type ExplorerBounds } from "@/explorerBoundsSync";
import { useMainWindowMaximized } from "@/hooks/useMainWindowMaximized";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { setRadialNavSurfaceActive } from "@/lib/radialNavOverlayHost";
import {
  onYoutubeAuthSurfaceEnter,
  onYoutubeAuthSurfaceLeave,
} from "@/lib/youtubeAuthSurface";
import { profileNeedsIdentityProbe } from "@/lib/youtubeProfileSession";
import {
  profileNeedsAvatarProbe,
  runMusicExploreProfileProbe,
} from "@/lib/youtubeProfileProbeRunner";
import type { MusicView } from "@/store/types";
import { useMusicExploreWebviewSync } from "./useMusicExploreWebviewSync";

/** Owns the embedded music.youtube.com webview: placement, probes, reload and pending navigation. */
export function useMusicExploreWebview(
  exploreWebviewActive: boolean,
  activeView: MusicView,
  nativeSurfacesCovered: boolean,
) {
  const nativeSurfacesCoveredRef = useRef(nativeSurfacesCovered);
  nativeSurfacesCoveredRef.current = nativeSurfacesCovered;
  const isMainMaximized = useMainWindowMaximized();

  const webviewHostRef = useRef<HTMLDivElement | null>(null);
  const musicExploreWebviewRef = useRef<Webview | null>(null);
  const musicExploreCreatingRef = useRef(false);
  const musicExploreLastBoundsRef = useRef<ExplorerBounds | null>(null);
  const musicExploreScheduleRef = useRef<(() => void) | null>(null);
  const musicExploreNavigatePendingRef = useRef<string | null>(null);
  const injectMusicExploreBridgeRef = useRef<
    ((opts?: { includeInit?: boolean }) => Promise<void>) | null
  >(null);
  const runPendingMusicExploreNavigateRef = useRef<() => Promise<void>>(async () => {});
  const prevExploreWebviewActiveRef = useRef(false);
  runPendingMusicExploreNavigateRef.current = async () => {
    const url = musicExploreNavigatePendingRef.current;
    if (!url) return;
    const wv =
      musicExploreWebviewRef.current
      ?? (await getEmbeddedExplorerWebview(MUSIC_EXPLORE_WEBVIEW_LABEL));
    if (!wv) return;
    try {
      await invoke("eval_in_webview", {
        label: MUSIC_EXPLORE_WEBVIEW_LABEL,
        script: explorerForceNavigateScript(url),
      });
      musicExploreNavigatePendingRef.current = null;
    } catch {
      /* webview hidden or still attaching */
    }
  };

  const assignWebviewHostRef = useCallback((el: HTMLDivElement | null) => {
    webviewHostRef.current = el;
    if (el) {
      musicExploreLastBoundsRef.current = null;
      musicExploreScheduleRef.current?.();
      runExplorerLayoutTransitionFollowUp(
        musicExploreScheduleRef.current ?? (() => {}),
        400,
      );
    }
  }, []);

  const resyncExploreWebview = useCallback(() => {
    musicExploreLastBoundsRef.current = null;
    const schedule = musicExploreScheduleRef.current;
    if (!schedule) return;
    schedule();
    runExplorerLayoutTransitionFollowUp(schedule, 400);
  }, []);

  useEffect(() => {
    void getEmbeddedExplorerWebview(MUSIC_EXPLORE_WEBVIEW_LABEL).then((webview) => {
      if (webview) musicExploreWebviewRef.current = webview;
    });
  }, []);

  const musicExploreProbeOnceRef = useRef(false);

  useEffect(() => {
    const was = prevExploreWebviewActiveRef.current;
    prevExploreWebviewActiveRef.current = exploreWebviewActive;
    if (!was && exploreWebviewActive) {
      onYoutubeAuthSurfaceEnter();
    }
    if (was && !exploreWebviewActive) {
      onYoutubeAuthSurfaceLeave();
    }
  }, [exploreWebviewActive]);

  useEffect(() => {
    if (!exploreWebviewActive) {
      musicExploreProbeOnceRef.current = false;
      return;
    }
    if (musicExploreProbeOnceRef.current) return;
    const { youtubeExplorerProfile, youtubeSessionStatus } =
      useRuforgeStore.getState();
    if (
      !profileNeedsAvatarProbe()
      && !profileNeedsIdentityProbe(youtubeExplorerProfile, youtubeSessionStatus)
    ) {
      return;
    }
    musicExploreProbeOnceRef.current = true;
    const t = window.setTimeout(() => {
      void runMusicExploreProfileProbe("music-explore-open");
    }, 1500);
    return () => clearTimeout(t);
  }, [exploreWebviewActive]);

  useEffect(() => {
    if (!exploreWebviewActive) return;
    musicExploreLastBoundsRef.current = null;
    const schedule = musicExploreScheduleRef.current;
    if (!schedule) return;
    schedule();
    runExplorerLayoutTransitionFollowUp(schedule, 400);
  }, [exploreWebviewActive]);

  useEffect(() => {
    if (!exploreWebviewActive) return;
    let cancelled = false;
    let frames = 0;
    const tick = () => {
      if (cancelled) return;
      frames += 1;
      if (webviewHostRef.current) {
        musicExploreLastBoundsRef.current = null;
        musicExploreScheduleRef.current?.();
        return;
      }
      if (frames < 90) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return () => {
      cancelled = true;
    };
  }, [exploreWebviewActive]);

  useEffect(() => {
    setRadialNavSurfaceActive(MUSIC_EXPLORE_WEBVIEW_LABEL, exploreWebviewActive);
    return () => setRadialNavSurfaceActive(MUSIC_EXPLORE_WEBVIEW_LABEL, false);
  }, [exploreWebviewActive]);

  useMusicExploreWebviewSync(
    {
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
    },
    exploreWebviewActive,
    isMainMaximized,
  );

  const handleReloadExplore = useCallback(async () => {
    try {
      await invoke("eval_in_webview", {
        label: MUSIC_EXPLORE_WEBVIEW_LABEL,
        script: MUSIC_EXPLORE_RELOAD_IN_PLACE_SCRIPT,
      });
    } catch {
      /* webview not mounted */
    }

    for (const ms of [600, 1800, 3500]) {
      window.setTimeout(() => {
        void injectMusicExploreBridgeRef.current?.({ includeInit: true });
      }, ms);
    }
  }, []);

  const schedulePendingMusicExploreNavigate = useCallback(() => {
    void runPendingMusicExploreNavigateRef.current();
    runExplorerLayoutTransitionFollowUp(
      () => { void runPendingMusicExploreNavigateRef.current(); },
      400,
    );
    runExplorerLayoutTransitionFollowUp(
      () => { void runPendingMusicExploreNavigateRef.current(); },
      900,
    );
  }, []);

  const navigateExplore = useCallback(
    (url: string, switchToExplore: () => void) => {
      musicExploreNavigatePendingRef.current = url;
      musicExploreLastBoundsRef.current = null;
      switchToExplore();
      resyncExploreWebview();
      schedulePendingMusicExploreNavigate();
    },
    [resyncExploreWebview, schedulePendingMusicExploreNavigate],
  );

  useEffect(() => {
    if (activeView !== "explore" || !exploreWebviewActive) return;
    if (!musicExploreNavigatePendingRef.current) return;
    schedulePendingMusicExploreNavigate();
  }, [activeView, exploreWebviewActive, schedulePendingMusicExploreNavigate]);

  return { assignWebviewHostRef, resyncExploreWebview, handleReloadExplore, navigateExplore };
}
