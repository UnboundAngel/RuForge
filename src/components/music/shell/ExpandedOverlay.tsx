import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AudioHeroStage } from "@/components/player/AudioHeroStage";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { type IslandSkipDir } from "@/components/island/islandSkipMotion";
import { MusicLyricsView } from "../MusicLyricsView";
import { ExpandedTrackMeta } from "../ExpandedTrackMeta";

type ExpandedOverlayProps = {
  coverSrc: string | null;
  audioEl: HTMLAudioElement | null;
  isPaused: boolean;
  isMuted: boolean;
  skipDir: IslandSkipDir;
  lyricsOpen: boolean;
  onSeek: (seconds: number) => void;
  onTogglePlay: () => void;
  onLyricsAvailabilityChange?: (available: boolean) => void;
  onContextMenu?: (e: React.MouseEvent) => void;
};

export function ExpandedOverlay({
  coverSrc,
  audioEl,
  isPaused,
  isMuted,
  skipDir,
  lyricsOpen,
  onSeek,
  onTogglePlay,
  onLyricsAvailabilityChange,
  onContextMenu,
}: ExpandedOverlayProps) {
  const playingFile = useRuforgeStore((s) => s.playingFile);
  const reduceMotion = useReducedMotion();
  const trackKey = playingFile?.path ?? "";
  const artist = playingFile?.artist ?? playingFile?.albumArtist
    ?? (playingFile?.name.includes(" - ") ? playingFile.name.split(" - ")[0].trim() : "");

  const surfaceTransition = reduceMotion
    ? { duration: 0 }
    : { duration: 0.2, ease: [0.4, 0, 0.2, 1] as const };

  return (
    <div
      className="absolute inset-0 z-[2] overflow-hidden"
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu?.(e);
      }}
    >
      <AnimatePresence mode="wait" initial={false}>
        {lyricsOpen && playingFile ? (
          <motion.div
            key="lyrics"
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={surfaceTransition}
          >
            <MusicLyricsView
              mediaPath={playingFile.path}
              audioEl={audioEl}
              title={playingFile.name}
              artist={artist}
              onSeek={onSeek}
              onAvailabilityChange={onLyricsAvailabilityChange}
            />
          </motion.div>
        ) : (
          <motion.div
            key="preview"
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={surfaceTransition}
          >
            <AudioHeroStage
              coverSrc={coverSrc}
              audioEl={audioEl}
              connectKey={trackKey}
              skipDir={skipDir}
              isPaused={isPaused}
              isMuted={isMuted}
              layer="foreground"
              onTogglePlay={onTogglePlay}
            />
            <div className="absolute bottom-6 left-0 right-0 z-20 px-6 max-w-lg mx-auto w-full overflow-hidden">
              <ExpandedTrackMeta
                trackKey={trackKey}
                title={playingFile?.name ?? ""}
                artist={artist}
                album={playingFile?.album ?? null}
                skipDir={skipDir}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
