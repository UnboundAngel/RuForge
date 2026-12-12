import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { PanelRightClose, PanelRightOpen } from "lucide-react";

import type { MediaFile } from "@/types";
import type { SponsorBlockSegment } from "@/sponsorBlock";
import type { Chapter } from "@/types";
import type { PlayHistoryEntry } from "./musicPlayHistory";
import { MusicQueueTab } from "./MusicQueueTab";
import { MusicQueueDrop } from "./MusicQueueDrop";
import { MusicHistoryTab } from "./MusicHistoryTab";
import { MusicSegmentsTab } from "./MusicSegmentsTab";
import { MusicNowPlayingPanel } from "./MusicNowPlayingPanel";
import { nextQueueRowIsEndless, resolveQueueSourceLabel } from "./musicQueueSource";
import { useRuforgeStore } from "@/store/ruforgeStore";

export { MusicRightPanelMini } from "./MusicRightPanelMini";

export type RightPanelTab = "nowPlaying" | "queue" | "history" | "segments";

/** Matches design restriction: width 0.22s, ease [0.4, 0, 0.2, 1]. */
const PANEL_WIDTH_MS = 220;
const PANEL_WIDTH_TRANSITION =
  `width ${PANEL_WIDTH_MS / 1000}s cubic-bezier(0.4, 0, 0.2, 1), margin-left ${PANEL_WIDTH_MS / 1000}s cubic-bezier(0.4, 0, 0.2, 1)`;

type Props = {
  open: boolean;
  onClose: () => void;
  activeTab: RightPanelTab;
  onTabChange: (t: RightPanelTab) => void;
  shellFrame: boolean;
  /**
   * When the parent flex row uses `--music-shell-gap`, reclaim that gap while
   * closed (width 0) so the main column does not leave an empty chrome strip.
   */
  cancelFlexGap?: boolean;
  playingFile: MediaFile | null;
  coverSrc: string | null;
  trackTitle: string;
  trackArtist: string;
  audioEl: HTMLAudioElement | null;
  duration: number;
  effectivePlaylist: MediaFile[];
  playlistIndex: number;
  manualQueue: string[];
  folderAudioPlaylist: MediaFile[];
  onSeek: (t: number) => void;
  onPlay: (file: MediaFile) => void;
  onPlayHistory?: (file: MediaFile) => void;
  historyEntries: PlayHistoryEntry[];
  chapters: Chapter[] | null;
  sbSegments: SponsorBlockSegment[];
  musicOnlySkip: boolean;
  onToggleMusicOnlySkip: () => void;
  onToggleExpand?: () => void;
};

const PANEL_WIDTH = "var(--music-right-panel-width, 320px)";

export function MusicRightPanel({
  open,
  onClose,
  activeTab,
  onTabChange,
  shellFrame,
  cancelFlexGap = false,
  playingFile,
  coverSrc,
  trackTitle,
  trackArtist,
  audioEl,
  duration,
  effectivePlaylist,
  playlistIndex,
  manualQueue,
  folderAudioPlaylist,
  onSeek,
  onPlay,
  onPlayHistory,
  historyEntries,
  chapters,
  sbSegments,
  musicOnlySkip,
  onToggleMusicOnlySkip,
  onToggleExpand,
}: Props) {
  const reduceMotion = useReducedMotion();
  const hasChapters = !!(chapters && chapters.length >= 2);
  const hasSbSegments = sbSegments.some((s) => s.actionType === "skip");
  const showSegmentsTab = hasChapters || hasSbSegments;
  const nowPlaying = activeTab === "nowPlaying";

  // WebView2: a full-width body kept clipped at width 0 can leave a blank
  // composited layer after expand (clickable, invisible). Keep the aside in
  // the flex row so width can ease both ways; mount the body only while open
  // (and through the close ease) so nothing stays painted at width 0.
  const [bodyMounted, setBodyMounted] = useState(open);
  const [bodyGen, setBodyGen] = useState(0);
  useEffect(() => {
    if (open) {
      setBodyGen((g) => g + 1);
      setBodyMounted(true);
      return;
    }
    if (reduceMotion) {
      setBodyMounted(false);
      return;
    }
    const t = window.setTimeout(() => setBodyMounted(false), PANEL_WIDTH_MS);
    return () => window.clearTimeout(t);
  }, [open, reduceMotion]);

  const musicEndlessFromIndex = useRuforgeStore((s) => s.musicEndlessFromIndex);
  const musicQueueSource = useRuforgeStore((s) => s.musicQueueSource);
  const openMusicArtist = useRuforgeStore((s) => s.openMusicArtist);
  const nextRowIsEndless = nextQueueRowIsEndless({
    manualQueueLength: manualQueue.length,
    playlistIndex,
    effectivePlaylist,
    folderAudioPlaylist,
    endlessFromIndex: musicEndlessFromIndex,
  });
  const queueSource = resolveQueueSourceLabel(musicQueueSource, nextRowIsEndless);

  const panelBg = shellFrame ? "var(--music-bg)" : "var(--music-surface)";
  const closedMargin = cancelFlexGap ? "calc(-1 * var(--music-shell-gap))" : 0;

  return (
    <aside
      className="rf-music-right-panel h-full shrink-0 min-h-0 flex flex-col overflow-hidden"
      data-shell-frame={shellFrame ? "true" : "false"}
      data-open={open ? "true" : "false"}
      style={{
        width: open ? PANEL_WIDTH : 0,
        marginLeft: open ? 0 : closedMargin,
        background: panelBg,
        borderRadius: "var(--music-panel-radius)",
        pointerEvents: open ? "auto" : "none",
        transition: reduceMotion ? undefined : PANEL_WIDTH_TRANSITION,
      }}
      aria-hidden={!open}
    >
      {bodyMounted ? (
        <div
          key={bodyGen}
          className="relative flex h-full min-h-0 min-w-0 flex-col"
          style={{
            width: PANEL_WIDTH,
            transform: "translateZ(0)",
          }}
        >
          {nowPlaying && playingFile ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <MusicNowPlayingPanel
                playingFile={playingFile}
                coverSrc={coverSrc}
                title={trackTitle}
                artist={trackArtist}
                audioEl={audioEl}
                effectivePlaylist={effectivePlaylist}
                playlistIndex={playlistIndex}
                manualQueue={manualQueue}
                onClose={onClose}
                onSeek={onSeek}
                onPlay={onPlay}
                onOpenQueue={() => onTabChange("queue")}
                onOpenArtist={openMusicArtist}
                shellFrame={shellFrame}
                onToggleExpand={onToggleExpand}
              />
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="shrink-0 flex items-center justify-between px-3 h-10 gap-2">
                <div className="flex items-center gap-2 overflow-hidden min-w-0 flex-1">
                  <TabButton
                    active={activeTab === "queue"}
                    onClick={() => onTabChange("queue")}
                    label="Queue"
                  />
                  <TabButton
                    active={activeTab === "history"}
                    onClick={() => onTabChange("history")}
                    label="Recent"
                  />
                  {showSegmentsTab && (
                    <TabButton
                      active={activeTab === "segments"}
                      onClick={() => onTabChange("segments")}
                      label="Segments"
                    />
                  )}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="rf-music-tooltip-anchor shrink-0 w-7 h-7 flex items-center justify-center opacity-50 hover:opacity-100 transition-opacity"
                  style={{ color: "var(--music-text-secondary)" }}
                  aria-label="Minimize panel"
                  data-tooltip="Minimize panel"
                >
                  <PanelRightClose size={15} />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-hidden relative">
                <TabPanel active={activeTab === "queue"}>
                  <MusicQueueTab
                    playingFile={playingFile}
                    effectivePlaylist={effectivePlaylist}
                    playlistIndex={playlistIndex}
                    manualQueue={manualQueue}
                    queueSource={queueSource}
                    onPlay={onPlay}
                  />
                </TabPanel>
                <TabPanel active={activeTab === "history"}>
                  <MusicHistoryTab playingFile={playingFile} entries={historyEntries} onPlay={onPlayHistory ?? onPlay} />
                </TabPanel>
                <MusicQueueDrop />
                {showSegmentsTab && (
                  <TabPanel active={activeTab === "segments"}>
                    <MusicSegmentsTab
                      duration={duration}
                      chapters={chapters}
                      sbSegments={sbSegments}
                      musicOnlySkip={musicOnlySkip}
                      onToggleMusicOnlySkip={onToggleMusicOnlySkip}
                      onSeek={onSeek}
                    />
                  </TabPanel>
                )}
              </div>
            </div>
          )}
        </div>
      ) : null}
    </aside>
  );
}

function TabPanel({
  active,
  children,
}: {
  active: boolean;
  children: React.ReactNode;
}) {
  // A tab mounts the first time it is shown, then stays mounted so it keeps its scroll. Mounting
  // every hidden list up front landed in the same frames as the panel's open ease.
  const [shown, setShown] = useState(active);
  if (active && !shown) setShown(true);
  return (
    <div
      className="absolute inset-0 flex flex-col min-h-0"
      style={{
        pointerEvents: active ? "auto" : "none",
        visibility: active ? "visible" : "hidden",
      }}
      aria-hidden={!active}
    >
      {shown ? children : null}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-active={active ? "true" : "false"}
      className="rf-music-panel-tab shrink-0 py-2 text-[12px] font-bold whitespace-nowrap"
    >
      {label}
    </button>
  );
}

export function MusicRightPanelToggle({
  open,
  onToggle,
}: {
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="rf-music-tooltip-anchor w-7 h-7 flex items-center justify-center opacity-50 hover:opacity-100"
      style={{ color: "var(--music-text-secondary)" }}
      aria-label={open ? "Minimize panel" : "Expand panel"}
      data-tooltip={open ? "Minimize panel" : "Expand panel"}
    >
      {open ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
    </button>
  );
}
