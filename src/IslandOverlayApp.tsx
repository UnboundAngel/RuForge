import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useCallback, useEffect, useState, type MouseEvent } from "react";
import { motion } from "motion/react";

import { DynamicIsland, type DynamicIslandContent } from "@/components/island/DynamicIsland";
import { AppTooltipLayer } from "@/components/ui/TooltipLayer";
import {
  emitDesktopIslandControl,
  listenDesktopIslandState,
  restoreMainFromDesktopIsland,
  type DesktopIslandStatePayload,
} from "@/lib/desktopIslandBridge";
import { resolveOverlayIslandState, type IslandExpandedTarget } from "@/lib/islandOverlayState";
import { useIslandDownloadTurn } from "@/components/island/useIslandDownloadTurn";
import { noteIslandSkipDir } from "@/lib/islandSkipDirection";
import { useOverlayWaveformLevels } from "@/hooks/useOverlayWaveformLevels";
import {
  useIslandClickThrough,
  useIslandFollowActiveMonitor,
  useIslandOverlayBounds,
} from "@/hooks/useIslandOverlayWindow";
import { islandOverlayBounds } from "@/lib/islandOverlayBounds";
import { ISLAND_WATCHLIST_HOLD_GRACE_MS } from "@/watchlist/islandWatchlist";

const EMPTY_CONTENT: DynamicIslandContent = {
  coverSrc: null,
  trackKey: "",
  title: "",
  subtitle: null,
  stubLabel: null,
  paused: true,
  waveformPaused: true,
  accentColor: "#EDCF9B",
  currentTime: 0,
  duration: 0,
  progress: 0,
  showTrackSkip: false,
  showExpandedControls: false,
  hasPrev: false,
  hasNext: false,
  isStub: false,
  canSeek: false,
  isMuted: false,
  volume: 1,
  loopMode: "off",
  audioOutputDeviceId: "",
  audioOutputDevices: [],
};

export default function IslandOverlayApp() {
  const [payload, setPayload] = useState<DesktopIslandStatePayload | null>(null);
  const [expandedTarget, setExpandedTarget] = useState<IslandExpandedTarget>(null);

  useEffect(() => {
    document.documentElement.classList.add("ruforge-island-root");
    return () => {
      document.documentElement.classList.remove("ruforge-island-root");
    };
  }, []);

  useEffect(() => {
    void invoke("island_overlay_ready").catch(() => {});
    const unlisten = listenDesktopIslandState((next) => {
      setPayload((prev) => {
        if (
          next.skipDir != null &&
          next.content.trackKey &&
          next.content.trackKey !== prev?.content.trackKey
        ) {
          noteIslandSkipDir(next.skipDir);
        }
        return next;
      });
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  const hasSession = Boolean(payload?.content.trackKey);
  const download = payload?.download ?? null;
  const notice = payload?.notice ?? null;
  const watchlist = payload?.watchlist ?? null;
  const hasActivity = hasSession || download != null || notice != null || watchlist != null;
  const visible = hasActivity || payload?.idle === true;

  const hovered = useIslandClickThrough(visible);
  const downloadTurn = useIslandDownloadTurn(download, hasSession && expandedTarget == null, hovered);
  const islandState = resolveOverlayIslandState({
    expandedTarget,
    hasSession,
    hasNotice: notice != null,
    hasDownload: download != null,
    watchlist,
    downloadTurn,
  });
  const isExpanded = islandState === "expanded";
  const anyExpanded =
    isExpanded || islandState === "watchlist-expanded" || islandState === "download-expanded";

  useEffect(() => {
    if (!hasSession) setExpandedTarget((t) => (t === "music" ? null : t));
  }, [hasSession]);

  useEffect(() => {
    if (!watchlist) setExpandedTarget((t) => (t === "watchlist" ? null : t));
  }, [watchlist]);

  const hasDownload = download != null;
  useEffect(() => {
    if (!hasDownload) setExpandedTarget((t) => (t === "download" ? null : t));
  }, [hasDownload]);

  // The main window owns the dwell timer, so it needs to know when the pointer is on the pill.
  const watchlistHeld = watchlist != null && (hovered || islandState === "watchlist-expanded");
  useEffect(() => {
    void emitDesktopIslandControl({ type: "watchlistHold", held: watchlistHeld });
  }, [watchlistHeld]);

  useEffect(() => {
    if (islandState !== "watchlist-expanded" || hovered) return;
    const timer = window.setTimeout(() => {
      setExpandedTarget((t) => (t === "watchlist" ? null : t));
    }, ISLAND_WATCHLIST_HOLD_GRACE_MS);
    return () => window.clearTimeout(timer);
  }, [islandState, hovered]);

  const bounds = islandOverlayBounds(islandState);
  useIslandOverlayBounds(bounds.width, bounds.height);
  useIslandFollowActiveMonitor(visible && !anyExpanded);

  useEffect(() => {
    void invoke("set_island_expanded", { expanded: anyExpanded }).catch(() => {});
  }, [anyExpanded]);

  useEffect(() => {
    if (!anyExpanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpandedTarget(null);
    };
    const collapse = () => setExpandedTarget(null);
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", collapse);
    const unlistenFocus = getCurrentWindow().onFocusChanged(({ payload: focused }) => {
      if (!focused) collapse();
    });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", collapse);
      void unlistenFocus.then((fn) => fn());
    };
  }, [anyExpanded]);

  const content: DynamicIslandContent = payload
    ? {
        ...payload.content,
        showExpandedControls: isExpanded && !payload.content.isStub,
      }
    : EMPTY_CONTENT;

  const waveformLevels = useOverlayWaveformLevels(
    content.waveformPaused || content.paused,
    payload?.waveformLevels ?? [],
  );

  const handleShellClick = useCallback(() => {
    if (islandState === "watchlist") {
      setExpandedTarget("watchlist");
      return;
    }
    if (islandState === "watchlist-expanded" || islandState === "download-expanded") {
      setExpandedTarget(null);
      return;
    }
    if (islandState === "download") {
      setExpandedTarget("download");
      return;
    }
    if (!hasSession) {
      void restoreMainFromDesktopIsland();
      return;
    }
    setExpandedTarget((prev) => (prev === "music" ? null : "music"));
  }, [hasSession, islandState]);

  const handleWatchlistQueue = useCallback((videoId: string) => {
    void emitDesktopIslandControl({ type: "watchlistQueue", videoId });
  }, []);

  const handleWatchlistOpen = useCallback(async (videoId: string) => {
    await restoreMainFromDesktopIsland();
    void emitDesktopIslandControl({ type: "watchlistOpen", videoId });
  }, []);

  const handleOpenDownloads = useCallback(async () => {
    setExpandedTarget(null);
    await restoreMainFromDesktopIsland();
    void emitDesktopIslandControl({ type: "openDownloads" });
  }, []);

  const handleStartDownload = useCallback((jobId: string) => {
    void emitDesktopIslandControl({ type: "startDownload", jobId });
  }, []);

  const handleWatchlistMarkAllSeen = useCallback(() => {
    void emitDesktopIslandControl({ type: "watchlistMarkAllSeen" });
  }, []);

  const handleWatchlistShowMore = useCallback(async () => {
    await restoreMainFromDesktopIsland();
    void emitDesktopIslandControl({ type: "watchlistShowAll" });
  }, []);

  const handlePlayPause = useCallback((e: MouseEvent) => {
    e.stopPropagation();
    void emitDesktopIslandControl({ type: "togglePlay" });
  }, []);

  const handleSeek = useCallback((seconds: number) => {
    void emitDesktopIslandControl({ type: "seek", seconds });
  }, []);

  const handleBeginScrub = useCallback(() => {
    void emitDesktopIslandControl({ type: "beginScrub" });
  }, []);

  const handleReleaseScrub = useCallback((seconds: number) => {
    void emitDesktopIslandControl({ type: "releaseScrub", seconds });
  }, []);

  const handleOpenPlayer = useCallback(async (e: MouseEvent) => {
    e.stopPropagation();
    await restoreMainFromDesktopIsland();
    void emitDesktopIslandControl({ type: "openPlayer" });
  }, []);

  const handleSkipBySeconds = useCallback(
    (delta: number) => (e: MouseEvent) => {
      e.stopPropagation();
      void emitDesktopIslandControl({ type: "skipBy", delta });
    },
    [],
  );

  const handleToggleLoop = useCallback((e: MouseEvent) => {
    e.stopPropagation();
    void emitDesktopIslandControl({ type: "loop" });
  }, []);

  const handlePopOut = useCallback((e: MouseEvent) => {
    e.stopPropagation();
    void emitDesktopIslandControl({ type: "popOut" });
  }, []);

  const musicMode = payload?.navMode === "music";

  return (
    <div
      className="pointer-events-none flex h-full w-full justify-center overflow-visible bg-transparent pt-[6px]"
      data-rf-nav-mode={musicMode ? "music" : "media"}
      data-music-mode={musicMode ? "true" : undefined}
    >
      <motion.div
        initial={false}
        animate={visible ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.7 }}
        transition={
          visible
            ? { duration: 0.18, ease: [0.16, 1, 0.3, 1] }
            : { duration: 0.26, ease: [0.4, 0, 1, 1], delay: 0.2 }
        }
        className={`origin-top ${hasActivity ? "pointer-events-auto" : "pointer-events-none"}`}
        data-island-hit={hasActivity ? "" : undefined}
      >
        <DynamicIsland
          compactPills
          state={islandState}
          content={content}
          waveformLevels={waveformLevels}
          skipDirHint={payload?.skipDir ?? null}
          download={download}
          onOpenDownloads={() => void handleOpenDownloads()}
          onStartDownload={handleStartDownload}
          notice={notice}
          watchlist={watchlist}
          onWatchlistQueue={handleWatchlistQueue}
          onWatchlistOpen={(id) => void handleWatchlistOpen(id)}
          onWatchlistMarkAllSeen={handleWatchlistMarkAllSeen}
          onWatchlistShowMore={() => void handleWatchlistShowMore()}
          onClick={handleShellClick}
          onPlayPause={handlePlayPause}
          onSeek={handleSeek}
          onBeginScrub={handleBeginScrub}
          onReleaseScrub={handleReleaseScrub}
          onOpenPlayer={handleOpenPlayer}
          onSkipPrev={(e) => {
            e.stopPropagation();
            void emitDesktopIslandControl({ type: "skipPrev" });
          }}
          onSkipNext={(e) => {
            e.stopPropagation();
            void emitDesktopIslandControl({ type: "skipNext" });
          }}
          onSkipBySeconds={handleSkipBySeconds}
          onVolume={(volume) => {
            void emitDesktopIslandControl({ type: "volume", volume });
          }}
          onMuted={(muted) => {
            void emitDesktopIslandControl({ type: "muted", muted });
          }}
          onToggleLoop={handleToggleLoop}
          onAudioOutput={(deviceId) => {
            void emitDesktopIslandControl({ type: "audioOutput", deviceId });
          }}
          onPopOut={handlePopOut}
        />
      </motion.div>
      <AppTooltipLayer />
    </div>
  );
}
