import { useCallback, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Ban, Download, Loader2, X } from "@/components/icons/blade/icons";
import { useRuforgeStore } from "@/store/ruforgeStore";
import {
  countActivePlaylistDownloads,
  musicExploreTrackDownloadUi,
} from "@/lib/musicExploreDownloadStatus";
import { sanitizePlaylistFolderName } from "@/youtubeUrl";
import { musicPlaylistKey, musicTrackKey } from "@/lib/musicExploreTracks";
import type { MusicExploreShelfLink } from "@/lib/musicExplorePageContext";
import type { MusicExploreHarvestedTracklist } from "@/lib/musicExploreTracklistHarvest";
import {
  MusicExploreDownloadCollapsed,
  type CollapsedCelebrate,
} from "./MusicExploreDownloadCollapsed";
import { useScrollEdgeState } from "@/hooks/useScrollEdgeState";
import { ExploreTrackRow } from "./explore-download/ExploreTrackRow";
import { ExplorePlaylistCard } from "./explore-download/ExplorePlaylistCard";
import { useTrackSelection } from "./explore-download/useTrackSelection";
import { useEnqueueExploreTracks } from "./explore-download/useEnqueueExploreTracks";
import { useExplorePanelLoader } from "./explore-download/useExplorePanelLoader";

type Props = {
  /** The current browse URL (ignored in paste mode). */
  url: string;
  /** Visible album/playlist links from the YTM webview shelves. */
  shelfLinks?: MusicExploreShelfLink[];
  /** Album/playlist tracklist harvested from ytmusic-browse-response.data. */
  harvestedTracklist?: MusicExploreHarvestedTracklist | null;
  /** Current YTM page title (album/playlist name). */
  pageTitle?: string | null;
  /** Live webview page URLs used to decide whether null harvest may still arrive. */
  webviewHarvestUrls?: readonly string[];
  collapsed?: boolean;
  dockMinimized?: boolean;
  onClose: () => void;
  onMinimize?: () => void;
  /** Completion orb state (owned by MusicShell for all download sources). */
  celebrating?: CollapsedCelebrate | null;
};

export function MusicExploreDownloadPanel({
  url,
  shelfLinks = [],
  harvestedTracklist = null,
  pageTitle = null,
  webviewHarvestUrls = [],
  collapsed = false,
  dockMinimized = false,
  onClose,
  onMinimize,
  celebrating = null,
}: Props) {
  const downloadJobs = useRuforgeStore((s) => s.downloadJobs);
  const removeDownloadJob = useRuforgeStore((s) => s.removeDownloadJob);

  const { selected, setSelected, clearSelection, handleRowClick } = useTrackSelection();
  const enqueueTracks = useEnqueueExploreTracks();
  const { phase, openPlaylist, loadAllRemaining, removeCompletedFromPlaylist } =
    useExplorePanelLoader({
      url,
      shelfLinks,
      harvestedTracklist,
      pageTitle,
      webviewHarvestUrls,
      setSelected,
      clearSelection,
    });

  useEffect(() => {
    if (!celebrating || celebrating.kind !== "complete") return;
    const url = celebrating.url;
    const t = window.setTimeout(() => {
      removeCompletedFromPlaylist([url]);
    }, 2100);
    return () => window.clearTimeout(t);
  }, [celebrating?.url, celebrating?.kind, removeCompletedFromPlaylist]);

  const selectedTracks =
    phase.kind === "playlist"
      ? phase.items.filter((t, i) => selected.has(musicTrackKey(t, i)))
      : [];

  const isLoading = phase.kind === "loading";

  const activeDownloadCount = useMemo(() => {
    if (phase.kind !== "playlist") return 0;
    return countActivePlaylistDownloads(downloadJobs, phase.items);
  }, [phase, downloadJobs]);

  const isRetrying = useMemo(() => {
    if (phase.kind !== "playlist") return false;
    const folder = sanitizePlaylistFolderName(phase.playlistTitle);
    if (!folder) return false;
    return downloadJobs.some(
      (j) =>
        j.options.playlistOutputFolder === folder &&
        (j.attemptCount ?? 1) > 1 &&
        (j.status === "queued" || j.status === "downloading"),
    );
  }, [phase, downloadJobs]);

  const totalActiveJobCount = useMemo(
    () => downloadJobs.filter(
      (j) => j.status === "queued" || j.status === "downloading" || j.status === "paused",
    ).length,
    [downloadJobs],
  );

  const handleCancelAll = useCallback(() => {
    for (const job of downloadJobs) {
      if (job.status === "queued" || job.status === "downloading" || job.status === "paused") {
        void removeDownloadJob(job.id, { manual: true });
      }
    }
  }, [downloadJobs, removeDownloadJob]);

  const {
    scrollRef: contentScrollRef,
    edges: contentScrollEdges,
    onScroll: onContentScroll,
  } = useScrollEdgeState([phase, collapsed, dockMinimized]);

  if (collapsed) {
    if (dockMinimized) return null;
    const playlistItems = phase.kind === "playlist" ? phase.items : [];
    return (
      <div
        className="flex flex-col flex-1 min-h-0 w-full"
        style={{ background: "var(--music-surface)", color: "var(--music-text-primary)" }}
      >
        <MusicExploreDownloadCollapsed
          items={playlistItems}
          downloadJobs={downloadJobs}
          celebrating={celebrating}
          loading={phase.kind === "loading"}
          playlistBatch={
            (phase.kind === "playlist" && playlistItems.length > 1) ||
            (playlistItems.length === 0 && totalActiveJobCount > 1)
          }
          onMinimize={onMinimize}
          onCancelAll={totalActiveJobCount > 0 ? handleCancelAll : undefined}
        />
      </div>
    );
  }

  return (
    <div
      className="flex flex-col flex-1 min-h-0 min-w-0 w-full"
      style={{ background: "var(--music-surface)", color: "var(--music-text-primary)" }}
    >
      {/* Header */}
      <div
        className="shrink-0 flex items-center gap-2 px-3 py-2.5"
      >
        <div className="flex-1 min-w-0">
          {isLoading ? (
            <div className="flex items-center gap-2">
              <Loader2 size={13} className="animate-spin shrink-0" style={{ color: "var(--music-accent)" }} />
              <span className="text-[11px] truncate" style={{ color: "var(--music-text-muted)" }}>
                Fetching...
              </span>
            </div>
          ) : phase.kind === "playlist" ? (
            <div className="flex flex-col min-w-0 gap-0.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[11px] font-semibold truncate">{phase.playlistTitle}</span>
                {phase.total != null && (
                  <span className="text-[10px] shrink-0" style={{ color: "var(--music-text-muted)" }}>
                    ({phase.items.length}/{phase.total})
                  </span>
                )}
              </div>
              {activeDownloadCount > 0 && (
                <motion.span
                  initial={{ opacity: 0, y: -2 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-center gap-1 text-[10px] font-medium"
                  style={{ color: "var(--music-accent)" }}
                >
                  <Loader2 size={10} className="animate-spin shrink-0" />
                  Downloading {activeDownloadCount}…
                </motion.span>
              )}
              {isRetrying && (
                <motion.span
                  initial={{ opacity: 0, y: -2 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-center gap-1 text-[10px]"
                  style={{ color: "var(--music-text-muted)" }}
                >
                  <Loader2 size={10} className="animate-spin shrink-0" />
                  Retrying failed items…
                </motion.span>
              )}
            </div>
          ) : phase.kind === "browse" ? (
            <span className="text-[11px] font-semibold truncate">{phase.result.title || "Pick a playlist"}</span>
          ) : (
            <span className="text-[11px] font-semibold" style={{ color: "var(--music-text-secondary)" }}>
              Paste link
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {phase.kind === "playlist" && selectedTracks.length > 0 && (
            <button
              type="button"
              onClick={() => { enqueueTracks(selectedTracks, phase.playlistTitle, phase.playlistUrl, phase.sidecarMetadata); setSelected(new Set()); }}
              className="flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold hover:opacity-80 transition-opacity"
              style={{ background: "var(--music-accent)", color: "#fff" }}
            >
              <Download size={10} />
              {selectedTracks.length}
            </button>
          )}
          {phase.kind === "playlist" && selectedTracks.length === 0 && (
            <button
              type="button"
              onClick={() => enqueueTracks(phase.items, phase.playlistTitle, phase.playlistUrl, phase.sidecarMetadata)}
              className="rf-music-tooltip-anchor flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold border hover:bg-white/10 transition-colors"
              style={{ borderColor: "var(--music-border)", color: "var(--music-text-primary)" }}
              data-tooltip="Download all loaded tracks"
            >
              <Download size={10} />
              All
            </button>
          )}
          {totalActiveJobCount > 0 && (
            <button
              type="button"
              onClick={handleCancelAll}
              className="rf-music-tooltip-anchor w-6 h-6 flex items-center justify-center opacity-50 hover:opacity-100 transition-opacity rounded"
              style={{ color: "var(--music-text-secondary)" }}
              aria-label="Stop all downloads"
              data-tooltip="Stop all"
            >
              <Ban size={12} />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 flex items-center justify-center opacity-50 hover:opacity-100 transition-opacity rounded"
            style={{ color: "var(--music-text-secondary)" }}
            aria-label="Close"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Content */}
      <div
        className="rf-scroll-edge-wrap flex-1 min-h-0"
        data-scroll-top={contentScrollEdges.top ? "true" : undefined}
        data-scroll-bottom={contentScrollEdges.bottom ? "true" : undefined}
      >
        <div
          ref={contentScrollRef}
          onScroll={onContentScroll}
          className="h-full overflow-y-auto rf-scrollbar px-2 py-1.5"
        >
        {phase.kind === "idle" && (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-center px-4">
            <p className="text-[11px]" style={{ color: "var(--music-text-muted)" }}>
              Browse to a playlist or paste a link to get started.
            </p>
          </div>
        )}

        {phase.kind === "loading" && (
          <div className="flex items-center justify-center h-full">
            <Loader2 size={20} className="animate-spin" style={{ color: "var(--music-accent)" }} />
          </div>
        )}

        {phase.kind === "error" && (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-center px-4">
            <p className="text-[11px]" style={{ color: "var(--music-text-muted)" }}>{phase.message}</p>
          </div>
        )}

        {phase.kind === "browse" && (
          <div className="flex flex-col gap-1.5">
            {phase.result.playlists.length === 0 ? (
              <p className="text-[11px] py-4 text-center" style={{ color: "var(--music-text-muted)" }}>
                {phase.result.browseKind === "channel_tabs_only"
                  ? "Open the Albums or Browse tab for this artist in Explore, then Pick tracks again."
                  : "No albums or playlists found. Try the Browse tab or paste a playlist link."}
              </p>
            ) : (
              phase.result.playlists.map((pl, i) => (
                <ExplorePlaylistCard
                  key={musicPlaylistKey(pl, i)}
                  pl={pl}
                  index={i}
                  artistThumbnail={phase.result.thumbnail}
                  onClick={() => void openPlaylist(pl)}
                />
              ))
            )}
          </div>
        )}

        {phase.kind === "playlist" && (
          <>
            <AnimatePresence initial={false} mode="popLayout">
              {phase.items.slice(0, phase.visibleCount).map((track, i) => {
                const key = musicTrackKey(track, i);
                const downloadUi = musicExploreTrackDownloadUi(downloadJobs, track.url);
                return (
                  <ExploreTrackRow
                    key={key}
                    track={track}
                    index={i}
                    selected={selected.has(key)}
                    downloadUi={downloadUi}
                    animDelay={Math.min(i * 0.025, 0.35)}
                    onRowClick={(shift) => handleRowClick(phase.items, i, key, shift)}
                    onDownload={() => enqueueTracks([track], phase.playlistTitle, phase.playlistUrl, phase.sidecarMetadata)}
                  />
                );
              })}
            </AnimatePresence>

            {phase.hasMore && !phase.loadingMore && (
              <button
                type="button"
                onClick={() => void loadAllRemaining()}
                className="w-full mt-1 py-2 rounded-lg text-[11px] font-medium border hover:bg-white/8 transition-colors"
                style={{ borderColor: "var(--music-border)", color: "var(--music-text-secondary)" }}
              >
                Load all remaining
              </button>
            )}

            {phase.loadingMore && (
              <div className="flex items-center justify-center py-3">
                <Loader2 size={16} className="animate-spin" style={{ color: "var(--music-accent)" }} />
              </div>
            )}

            {!phase.hasMore && phase.items.length > 0 && phase.visibleCount >= phase.items.length && (
              <p className="text-center text-[10px] py-2" style={{ color: "var(--music-text-muted)" }}>
                {phase.items.length} track{phase.items.length !== 1 ? "s" : ""}
              </p>
            )}
          </>
        )}
        </div>
      </div>
    </div>
  );
}
