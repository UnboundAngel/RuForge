import { motion, AnimatePresence } from "motion/react";
import { Icon } from "@iconify/react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ExternalLink, Pin } from "lucide-react";
import { PlayPauseMorphIcon } from "@/components/ui/PlayPauseMorphIcon";
import { LoopModeSwapIcon } from "@/components/ui/LoopModeSwapIcon";
import { closeVideoMiniFromMini } from "@/lib/mainPlaybackClaim";
import { loopModeAriaLabel } from "@/playbackLoopStorage";
import { getArtistName, getTrackTitle } from "@/lib/miniTrackLabels";
import type { MediaFile } from "@/types";
import { MarqueeText } from "./MiniPrimitives";
import type { MiniPlaybackCore } from "./useMiniPlaybackCore";
import type { useMiniTrackNav } from "./useMiniTrackNav";

export function MiniMicroPanel({
  playingFile,
  core,
  nav,
  winWidth,
  isTinyMode,
  isHovering,
  isDragging,
  setIsDragging,
  sidebarShowsBack,
  isPinned,
  setIsPinned,
  sendBackToMain,
}: {
  playingFile: MediaFile | null;
  core: MiniPlaybackCore;
  nav: ReturnType<typeof useMiniTrackNav>;
  winWidth: number;
  isTinyMode: boolean;
  isHovering: boolean;
  isDragging: boolean;
  setIsDragging: (v: boolean) => void;
  sidebarShowsBack: boolean;
  isPinned: boolean;
  setIsPinned: (v: boolean) => void;
  sendBackToMain: () => Promise<void>;
}) {
  const { isPaused, loopMode, togglePlay, seek, cycleLoop } = core;
  const { queuedNext, skipToNextTrack } = nav;

  return (
    <motion.div
      key="micro"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 z-20 flex items-center pointer-events-none"
    >
      {/* Hover Sidebar (Left controls) */}
      <div
        className={`absolute left-1.5 w-8 z-30 flex flex-col items-center justify-between ${isTinyMode ? "top-1 bottom-1 py-1" : "top-1.5 bottom-1.5 py-1.5"} transition-all duration-300 pointer-events-auto bg-stone-950/85 backdrop-blur-md border border-white/10 rounded-2xl
          ${(isHovering || isDragging) ? "translate-x-0 opacity-100" : "-translate-x-12 opacity-0"}`}
      >
        {/* Top: Close Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void closeVideoMiniFromMini();
          }}
          className="w-6 h-6 flex items-center justify-center rounded-lg text-stone-400 hover:text-white hover:bg-white/10 active:scale-95 transition-all"
          data-tooltip="Close Player"
          aria-label="Close Player"
        >
          <Icon icon="tabler:x" width={16} height={16} />
        </button>

        {sidebarShowsBack ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void sendBackToMain();
            }}
            className="w-6 h-6 flex items-center justify-center rounded-lg text-stone-400 hover:text-white hover:bg-white/10 active:scale-95 transition-all"
            data-tooltip="Back to Library"
            aria-label="Back to Library"
          >
            <ExternalLink size={12} strokeWidth={2.5} />
          </button>
        ) : null}

        <div
          className="w-6 h-6 flex items-center justify-center cursor-move text-stone-500 hover:text-stone-300 transition-colors"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            setIsDragging(true);
            void getCurrentWindow().startDragging();
          }}
          data-tooltip="Drag Window"
        >
          <div className="grid grid-cols-2 gap-1 opacity-20 pointer-events-none">
            {[...Array(8)].map((_, i) => <div key={i} className="w-0.5 h-0.5 bg-white rounded-full" />)}
          </div>
        </div>
      </div>

      {!isTinyMode && (
        <div
          className={`absolute top-1.5 right-1.5 z-30 flex items-center gap-1 transition-all duration-300 pointer-events-auto
            ${(isHovering || isDragging) ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-2 pointer-events-none"}`}
        >
          {!sidebarShowsBack && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void sendBackToMain();
              }}
              className="w-6 h-6 flex items-center justify-center rounded-lg text-stone-400 hover:text-white hover:bg-white/10 active:scale-95 transition-all"
              data-tooltip="Back to Library"
              aria-label="Back to Library"
            >
              <ExternalLink size={12} strokeWidth={2.5} />
            </button>
          )}
          <button
            type="button"
            onClick={async (e) => {
              e.stopPropagation();
              const newPinned = !isPinned;
              setIsPinned(newPinned);
              localStorage.setItem("miniplayer-pinned", newPinned.toString());
              await getCurrentWindow().setAlwaysOnTop(newPinned);
            }}
            className={`w-6 h-6 flex items-center justify-center rounded-lg active:scale-95 transition-all
              ${isPinned ? 'text-[color:var(--accent)] bg-[color:var(--accent)]/10' : 'text-stone-400 hover:text-white hover:bg-white/10'}`}
            data-tooltip={isPinned ? "Unpin Window" : "Pin Window"}
            aria-label={isPinned ? "Unpin Window" : "Pin Window"}
          >
            <Pin size={12} strokeWidth={2.5} className={isPinned ? 'fill-current' : ''} />
          </button>
        </div>
      )}

      <div className="w-full h-full relative overflow-hidden pointer-events-none">
        <AnimatePresence mode="wait" initial={false}>
          {isTinyMode ? (
            /* Size 1 (Tiny Mode): Marquee Title/Artist on Left, Right Play & Next */
            <motion.div
              key="tiny"
              initial={{ opacity: 0, y: 8 }}
              animate={{
                opacity: 1,
                y: 0,
                paddingLeft: isHovering || isDragging ? 44 : 12,
              }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-0 flex items-center justify-between pr-3 pointer-events-none"
            >
              <div className="flex items-center min-w-0 flex-1">
                {/* Title & Artist (metadata block with Marquee scrolling) */}
                <motion.div
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 8 }}
                  transition={{ type: "spring", damping: 20, stiffness: 180 }}
                  className="flex-1 flex flex-col justify-center min-w-0 mr-3 pointer-events-auto text-left"
                >
                  <MarqueeText
                    text={playingFile ? getTrackTitle(playingFile) : "No File"}
                    className="text-[11px] font-bold text-white leading-tight"
                    layoutKey={isHovering || isDragging}
                  />
                  {playingFile && getArtistName(playingFile) && (
                    <div className="w-full truncate text-[9px] text-stone-400 leading-normal mt-0.5">
                      {getArtistName(playingFile)}
                    </div>
                  )}
                </motion.div>
              </div>

              {/* Right: Controls (Play & Next/Forward) */}
              <div className="flex items-center space-x-2 pointer-events-auto shrink-0 pr-1">
                {/* Play/Pause */}
                <button
                  onClick={togglePlay}
                  className="w-7 h-7 rounded-full bg-[color:var(--accent)] hover:brightness-110 text-stone-950 flex items-center justify-center active:scale-95 transition-all duration-300"
                  data-tooltip={isPaused ? "Play" : "Pause"}
                  aria-label={isPaused ? "Play" : "Pause"}
                >
                  <PlayPauseMorphIcon playing={!isPaused} size={12} className={isPaused ? "ml-0.5" : undefined} />
                </button>

                {/* Next track */}
                <button
                  onClick={skipToNextTrack}
                  className="w-7 h-7 flex items-center justify-center text-stone-400 hover:text-white transition-all duration-300 active:scale-90 disabled:opacity-30"
                  data-tooltip="Next track"
                  aria-label="Next track"
                  disabled={!queuedNext}
                >
                  <Icon icon="tabler:player-skip-forward-filled" width={14} height={14} />
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void sendBackToMain();
                  }}
                  className={`w-7 h-7 flex items-center justify-center text-stone-400 hover:text-white transition-all duration-300 active:scale-90 ${
                    isHovering || isDragging ? "opacity-100" : "opacity-0 pointer-events-none"
                  }`}
                  data-tooltip="Back to Library"
                  aria-label="Back to Library"
                >
                  <ExternalLink size={13} strokeWidth={2.5} />
                </button>
              </div>
            </motion.div>
          ) : (
            /* Size 2 (Micro Mode): Controls only, right-aligned, hides Loop or Rewind under width thresholds */
            <motion.div
              key="micro"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-0 flex items-center justify-end pr-10 pointer-events-none"
              style={{ paddingLeft: "12px" }}
            >
              {/* Controls Area */}
              <div className="flex items-center justify-center space-x-3 pointer-events-auto">
                {/* Rewind */}
                {winWidth >= 210 && (
                  <button
                    onClick={() => seek(-15)}
                    className="w-7 h-7 flex items-center justify-center text-stone-400 hover:text-white transition-all duration-300 active:scale-90"
                    data-tooltip="Rewind 15s"
                    aria-label="Rewind 15s"
                  >
                    <Icon icon="tabler:rewind-backward-15" width={16} />
                  </button>
                )}

                {/* Play/Pause (Spotify style circle, user accent color) */}
                <button
                  onClick={togglePlay}
                  className="w-8 h-8 rounded-full bg-[color:var(--accent)] hover:brightness-110 text-stone-950 flex items-center justify-center active:scale-95 transition-all duration-300"
                  data-tooltip={isPaused ? "Play" : "Pause"}
                  aria-label={isPaused ? "Play" : "Pause"}
                >
                  <PlayPauseMorphIcon playing={!isPaused} size={14} className={isPaused ? "ml-0.5" : undefined} />
                </button>

                {/* Forward */}
                <button
                  onClick={() => seek(15)}
                  className="w-7 h-7 flex items-center justify-center text-stone-400 hover:text-white transition-all duration-300 active:scale-90"
                  data-tooltip="Forward 15s"
                  aria-label="Forward 15s"
                >
                  <Icon icon="tabler:rewind-forward-15" width={16} />
                </button>

                {/* Loop */}
                {winWidth >= 250 && (
                  <button
                    onClick={cycleLoop}
                    className={`w-7 h-7 flex items-center justify-center rounded-lg transition-all active:scale-90
                      ${loopMode !== "off" ? 'text-[color:var(--accent)]' : 'text-stone-400 hover:text-white'}`}
                    data-tooltip={loopModeAriaLabel(loopMode)}
                    aria-label={loopModeAriaLabel(loopMode)}
                  >
                    <LoopModeSwapIcon mode={loopMode} size={14} />
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
