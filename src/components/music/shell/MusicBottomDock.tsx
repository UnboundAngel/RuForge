import { AnimatePresence, motion } from "framer-motion";
import { useMainAudioPlayback } from "@/playback/mainAudioPlaybackContext";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { NowPlayingBar } from "../NowPlayingBar";
import { MusicStorageStrip } from "../MusicStorageStrip";
import type { RightPanelTab } from "../MusicRightPanel";

const sidebarEase = [0.4, 0, 0.2, 1] as const;

type Props = {
  showMusicStorageStrip: boolean;
  playerExpanded: boolean;
  lyricsOpen: boolean;
  lyricsAvailable: boolean;
  rightPanelOpen: boolean;
  rightPanelTab: RightPanelTab;
  onToggleExpand: () => void;
  onToggleLyrics: () => void;
  openRightPanel: (tab: RightPanelTab) => void;
  closeRightPanel: () => void;
};

export function MusicBottomDock({
  showMusicStorageStrip,
  playerExpanded,
  lyricsOpen,
  lyricsAvailable,
  rightPanelOpen,
  rightPanelTab,
  onToggleExpand,
  onToggleLyrics,
  openRightPanel,
  closeRightPanel,
}: Props) {
  const playback = useMainAudioPlayback();
  const playingFile = useRuforgeStore((s) => s.playingFile);

  return (
    <motion.div
      className="relative z-[50] shrink-0"
      initial={false}
      animate={{
        height: playingFile
          ? "var(--music-nowplaying-height)"
          : showMusicStorageStrip
            ? "var(--music-storage-strip-height)"
            : "var(--music-bottom-idle)",
      }}
      transition={{ duration: 0.28, ease: sidebarEase }}
    >
      <AnimatePresence mode="wait">
        {playingFile ? (
          <motion.div
            key="nowplaying"
            className="h-full"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <NowPlayingBar
              paused={playback.paused}
              duration={playback.duration}
              expanded={playerExpanded}
              lyricsOpen={lyricsOpen}
              lyricsAvailable={lyricsAvailable}
              playbackSpeed={playback.playbackSpeed}
              crossfadeSec={playback.crossfadeSec}
              hasChapters={playback.hasChapters}
              hasPrevInQueue={playback.hasPrevInQueue}
              hasNextInQueue={playback.hasNextInQueue}
              onTogglePlay={playback.togglePlay}
              onSkipPrev={playback.skipPrev}
              onSkipNext={playback.skipNext}
              onJumpPrevChapter={playback.jumpPrevChapter}
              onJumpNextChapter={playback.jumpNextChapter}
              onSetPlaybackSpeed={playback.setPlaybackSpeed}
              onSetCrossfadeSec={playback.setCrossfadeSec}
              onBeginScrub={playback.beginScrub}
              onReleaseScrub={playback.releaseScrub}
              onToggleExpand={onToggleExpand}
              onToggleLyrics={onToggleLyrics}
              rightPanelOpen={rightPanelOpen}
              queueShowing={rightPanelOpen && rightPanelTab === "queue"}
              onToggleRightPanel={() => {
                if (
                  rightPanelOpen
                  && (rightPanelTab === "queue"
                    || rightPanelTab === "history"
                    || rightPanelTab === "segments")
                ) {
                  closeRightPanel();
                  return;
                }
                openRightPanel("queue");
              }}
            />
          </motion.div>
        ) : showMusicStorageStrip ? (
          <motion.div
            key="storage"
            className="h-full"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <MusicStorageStrip />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.div>
  );
}
