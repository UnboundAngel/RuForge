import { useMemo, useState, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, ChevronUp, X } from "@/components/icons/blade/icons";
import type { DownloadJob } from "@/downloadQueue";
import { jobHasDownloadTransferStarted } from "@/downloadQueue";
import {
  isActiveMusicExploreDownloadUi,
  musicExploreTrackDownloadUi,
} from "@/lib/musicExploreDownloadStatus";
import type { MusicTrackInfo } from "@/lib/musicExploreTracks";
import { youtubeUrlsMatch } from "@/youtubeUrl";
import { cn } from "@/lib/utils";
import { OrbRing, TrackOrb } from "./explore-download/OrbParts";
import {
  ORB_GAP,
  ORB_RING_OUTSET,
  ORB_SIZE,
  clampPct,
  jobForTrack,
  resolveTrackThumb,
} from "./explore-download/orbShared";

export type CollapsedCelebrate = {
  kind: "complete" | "cancel";
  url: string;
  title: string;
  thumbnail: string | null;
  warning?: boolean;
  startPct?: number;
  /** Cancel hold: keep the pre-transfer spinner instead of a 0% stroke. */
  holdIndeterminate?: boolean;
};

function itemOrderIndex(items: MusicTrackInfo[], url: string): number {
  const idx = items.findIndex((t) => youtubeUrlsMatch(t.url, url));
  return idx >= 0 ? idx : Number.MAX_SAFE_INTEGER;
}

function synthesizeFromJobs(jobs: DownloadJob[]): MusicTrackInfo[] {
  return jobs
    .filter((j) => j.status === "queued" || j.status === "downloading" || j.status === "paused")
    .map((j) => ({
      id: j.url,
      url: j.url,
      title: j.metadata?.title ?? j.title ?? j.url,
      thumbnail: j.metadata?.thumbnail?.trim() || null,
      duration: null,
      artist: null,
      album: null,
    }));
}

function visibleCollapsedTracks(
  items: MusicTrackInfo[],
  downloadJobs: DownloadJob[],
  celebrating: CollapsedCelebrate | null,
): MusicTrackInfo[] {
  if (celebrating) {
    const hit = items.find((t) => youtubeUrlsMatch(t.url, celebrating.url));
    if (hit) return [hit];
    return [
      {
        id: celebrating.url,
        title: celebrating.title,
        url: celebrating.url,
        duration: null,
        thumbnail: celebrating.thumbnail,
        artist: null,
        album: null,
      },
    ];
  }
  const fromItems = items.filter((t) =>
    isActiveMusicExploreDownloadUi(musicExploreTrackDownloadUi(downloadJobs, t.url)),
  );
  // When the panel has no loaded items (bottom-bar enqueue without panel open),
  // synthesize orb stubs directly from active jobs so the sidebar isn't blank.
  if (fromItems.length === 0 && items.length === 0) {
    return synthesizeFromJobs(downloadJobs);
  }
  return fromItems;
}

function pickFocalTrack(
  visible: MusicTrackInfo[],
  items: MusicTrackInfo[],
  downloadJobs: DownloadJob[],
  celebrating: CollapsedCelebrate | null,
): MusicTrackInfo | null {
  if (visible.length === 0) return null;
  if (celebrating) {
    const hit = visible.find((t) => youtubeUrlsMatch(t.url, celebrating.url));
    if (hit) return hit;
  }
  const downloading = visible.find(
    (t) => musicExploreTrackDownloadUi(downloadJobs, t.url) === "downloading",
  );
  if (downloading) return downloading;
  const queued = [...visible]
    .filter((t) => musicExploreTrackDownloadUi(downloadJobs, t.url) === "queued")
    .sort((a, b) => itemOrderIndex(items, a.url) - itemOrderIndex(items, b.url));
  return queued[0] ?? visible[0];
}

/** Screen-top to screen-bottom; focal (active) is last so it sits on the bottom edge. */
function stackTopToBottom(
  visible: MusicTrackInfo[],
  items: MusicTrackInfo[],
  focal: MusicTrackInfo,
): MusicTrackInfo[] {
  const rest = visible
    .filter((t) => !youtubeUrlsMatch(t.url, focal.url))
    .sort((a, b) => itemOrderIndex(items, a.url) - itemOrderIndex(items, b.url));
  return [...rest, focal];
}

function stackOrbOpacity(index: number, total: number, isFocal: boolean): number {
  if (isFocal) return 1;
  const stepsFromFocal = total - 1 - index;
  return Math.max(0.22, 0.88 - stepsFromFocal * 0.22);
}

type CollapsedProps = {
  items: MusicTrackInfo[];
  downloadJobs: DownloadJob[];
  celebrating: CollapsedCelebrate | null;
  loading?: boolean;
  /** Multi-track playlist batch: one bubble until expanded. */
  playlistBatch?: boolean;
  onMinimize?: () => void;
  onCancelAll?: () => void;
};

export function MusicExploreDownloadCollapsed({
  items,
  downloadJobs,
  celebrating,
  loading = false,
  playlistBatch = false,
  onMinimize,
  onCancelAll,
}: CollapsedProps) {
  const [stackExpanded, setStackExpanded] = useState(false);

  const visibleItems = useMemo(
    () => visibleCollapsedTracks(items, downloadJobs, celebrating),
    [items, downloadJobs, celebrating],
  );

  const focalTrack = useMemo(
    () => pickFocalTrack(visibleItems, items, downloadJobs, celebrating),
    [visibleItems, items, downloadJobs, celebrating],
  );

  const showStack = !playlistBatch || stackExpanded;
  const stackTracks = useMemo(() => {
    if (!focalTrack) return [];
    if (!showStack) return [focalTrack];
    return stackTopToBottom(visibleItems, items, focalTrack);
  }, [focalTrack, showStack, visibleItems, items]);

  const collapseStack = useCallback(() => setStackExpanded(false), []);

  const togglePlaylistStack = useCallback(() => {
    if (!playlistBatch) return;
    setStackExpanded((v) => !v);
  }, [playlistBatch]);

  const showLoadingOrb = loading && visibleItems.length === 0;

  useEffect(() => {
    if (visibleItems.length <= 1) setStackExpanded(false);
  }, [visibleItems.length]);

  return (
    <div className="flex flex-1 flex-col min-h-0 items-center">
      <div
        className="flex flex-col items-center w-full min-h-0 flex-1 overflow-y-auto rf-scrollbar justify-end p-1.5"
        style={{ gap: ORB_GAP }}
      >
        {onCancelAll && visibleItems.length > 0 && (
          <button
            type="button"
            onClick={onCancelAll}
            className="rf-music-tooltip-anchor flex items-center justify-center w-6 h-4 opacity-30 hover:opacity-80 transition-opacity shrink-0"
            style={{ color: "var(--music-text-secondary)" }}
            aria-label="Cancel all downloads"
            data-tooltip="Cancel all"
          >
            <X size={11} />
          </button>
        )}

        {onMinimize && (
          <button
            type="button"
            onClick={onMinimize}
            className="rf-music-tooltip-anchor flex items-center justify-center w-6 h-4 opacity-30 hover:opacity-80 transition-opacity shrink-0"
            style={{ color: "var(--music-text-secondary)" }}
            aria-label="Minimize downloads to dock"
            data-tooltip="Minimize"
          >
            <ChevronDown size={11} />
          </button>
        )}

        {playlistBatch && stackExpanded && stackTracks.length > 1 && (
          <button
            type="button"
            onClick={collapseStack}
            className="rf-music-tooltip-anchor flex items-center justify-center w-6 h-4 opacity-30 hover:opacity-80 transition-opacity shrink-0"
            style={{ color: "var(--music-text-secondary)" }}
            aria-label="Collapse download stack"
            data-tooltip="Collapse"
          >
            <ChevronUp size={11} />
          </button>
        )}

        <AnimatePresence initial={false}>
          {showLoadingOrb ? (
            <motion.div
              key="loading-orb"
              initial={{ opacity: 0, y: 14, scale: 0.82 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.82 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="relative shrink-0 overflow-visible flex items-center justify-center"
              style={{ width: ORB_SIZE + ORB_RING_OUTSET * 2, height: ORB_SIZE + ORB_RING_OUTSET * 2 }}
            >
              <div className="relative" style={{ width: ORB_SIZE, height: ORB_SIZE }}>
                <div
                  className="absolute inset-0 rounded-full"
                  style={{ background: "var(--music-surface-raised)" }}
                />
                <OrbRing pct={0} indeterminate orbSize={ORB_SIZE} />
              </div>
            </motion.div>
          ) : (
            stackTracks.map((track, index) => {
              const isTerminalHold =
                !!celebrating && youtubeUrlsMatch(track.url, celebrating.url);
              const isCompleteTerminal =
                isTerminalHold && celebrating!.kind === "complete";
              const isCancelTerminal =
                isTerminalHold && celebrating!.kind === "cancel";
              const isWarningCelebrate =
                isCompleteTerminal && !!celebrating?.warning;
              const isFocal =
                !!focalTrack && youtubeUrlsMatch(track.url, focalTrack.url);
              const job = jobForTrack(downloadJobs, track.url);
              const rawLivePct = clampPct(job?.progress?.percentage ?? 0);
              const livePct =
                !isTerminalHold && job?.status === "downloading"
                  ? Math.min(rawLivePct, 99)
                  : rawLivePct;
              const indeterminate =
                (isCancelTerminal && !!celebrating?.holdIndeterminate) ||
                (!isTerminalHold &&
                  livePct < 100 &&
                  !!job &&
                  (job.status === "queued" ||
                    job.status === "paused" ||
                    (job.status === "downloading" &&
                      !jobHasDownloadTransferStarted(job))));
              const opacity = stackOrbOpacity(index, stackTracks.length, isFocal);
              const canToggleStack =
                playlistBatch && isFocal && visibleItems.length > 1;
              const completeStartPct = isCompleteTerminal
                ? Math.min(clampPct(celebrating?.startPct ?? livePct), 99)
                : livePct;
              const cancelStartPct = isCancelTerminal
                ? Math.min(clampPct(celebrating?.startPct ?? livePct), 99)
                : livePct;
              const orbPct = isCancelTerminal ? cancelStartPct : livePct;
              const thumbSrc = resolveTrackThumb(
                isTerminalHold
                  ? celebrating?.thumbnail ?? track.thumbnail
                  : track.thumbnail,
                track.url,
              );

              return (
                <motion.div
                  key={track.url}
                  initial={{ opacity: 0, y: 18, scale: 0.78 }}
                  animate={{ opacity, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 18, scale: 0.78 }}
                  transition={{
                    duration: 0.22,
                    ease: "easeOut",
                    delay: showStack && stackTracks.length > 1 ? index * 0.04 : 0,
                  }}
                  className={cn(canToggleStack && "cursor-pointer")}
                  onClick={canToggleStack ? togglePlaylistStack : undefined}
                  role={canToggleStack ? "button" : undefined}
                  tabIndex={canToggleStack ? 0 : undefined}
                  onKeyDown={
                    canToggleStack
                      ? (e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            togglePlaylistStack();
                          }
                        }
                      : undefined
                  }
                  aria-label={
                    canToggleStack
                      ? stackExpanded
                        ? "Collapse playlist downloads"
                        : "Expand playlist downloads"
                      : undefined
                  }
                >
                  <TrackOrb
                    thumbnail={thumbSrc}
                    title={isTerminalHold ? celebrating?.title ?? track.title : track.title}
                    pct={orbPct}
                    indeterminate={indeterminate}
                    completing={isCompleteTerminal}
                    completeStartPct={completeStartPct}
                    cancelling={isCancelTerminal}
                    cancelStartPct={cancelStartPct}
                    warning={isWarningCelebrate}
                    size={ORB_SIZE}
                  />
                </motion.div>
              );
            })
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
