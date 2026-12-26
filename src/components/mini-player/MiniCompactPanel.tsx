import { motion } from "motion/react";
import { ExternalLink } from "@/components/icons/blade/icons";
import { BladeIcon } from "@/components/icons/blade/BladeIcon";
import { VolumeIcon } from "@/components/icons/blade/BladeControlIcons";
import { ShuffleIcon } from "@/components/icons/blade/BladeControlIcons";
import { PlayPauseMorphIcon } from "@/components/ui/PlayPauseMorphIcon";
import { LoopModeSwapIcon } from "@/components/ui/LoopModeSwapIcon";
import { Slider } from "@/components/ui/Slider";
import { applyMediaOutputState } from "@/applyMediaOutputState";
import { loopModeAriaLabel } from "@/playbackLoopStorage";
import { getArtistName, getTrackTitle } from "@/lib/miniTrackLabels";
import type { MediaFile } from "@/types";
import { MarqueeText } from "./MiniPrimitives";
import { Waveform } from "./MiniWaveform";
import type { MiniPlaybackCore } from "./useMiniPlaybackCore";
import type { useMiniScrub } from "./useMiniScrub";
import type { useMiniTrackNav } from "./useMiniTrackNav";

export function MiniCompactPanel({
  playingFile,
  core,
  scrub,
  nav,
  winWidth,
  isHovering,
  isVolumeHovered,
  setIsVolumeHovered,
  sendBackToMain,
}: {
  playingFile: MediaFile;
  core: MiniPlaybackCore;
  scrub: ReturnType<typeof useMiniScrub>;
  nav: ReturnType<typeof useMiniTrackNav>;
  winWidth: number;
  isHovering: boolean;
  isVolumeHovered: boolean;
  setIsVolumeHovered: (v: boolean) => void;
  sendBackToMain: () => Promise<void>;
}) {
  const {
    isPaused,
    isMuted,
    setIsMuted,
    volumeLabel,
    setVolumeLabel,
    loopMode,
    mediaRef,
    endFadeGainRef,
    togglePlay,
    seek,
    cycleLoop,
  } = core;
  const { activeChapter } = scrub;
  const { isShuffling, toggleShuffle } = nav;

  const isUltraCompact = winWidth < 250;
  const isSuperUltraCompact = winWidth < 210;

  const buttonSpacing = isSuperUltraCompact
    ? "space-x-0.5"
    : isUltraCompact
    ? "space-x-1"
    : "space-x-2.5";

  const playBtnSize = isUltraCompact ? "w-7 h-7" : "w-9 h-9";
  const playIconSize = isUltraCompact ? 14 : 18;

  const controlBtnSize = isUltraCompact ? "w-6 h-6" : "w-7 h-7";
  const controlIconWidth = isUltraCompact ? 14 : 16;
  const rewindForwardIconWidth = isUltraCompact ? 14 : 18;

  const outerBtnSize = isUltraCompact ? "w-6 h-6" : "w-8 h-8";
  const outerIconSize = isUltraCompact ? 14 : 16;

  return (
    <motion.div
      key="compact"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 12 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="absolute inset-0 pointer-events-none"
    >

      {/* Cover Art and Metadata Row */}
      <motion.div
        animate={{ top: isHovering ? 36 : 16 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        className="absolute left-0 right-0 h-14 flex items-center justify-between px-3 z-10 pointer-events-none"
      >
        <div className="w-[min(38%,5.25rem)] shrink-0" />
        {/* Text Info: Title and Artist */}
        <div className="flex-1 min-w-0 flex flex-col justify-center pointer-events-auto">
          <MarqueeText text={getTrackTitle(playingFile)} className="text-[12px] font-bold text-stone-100 leading-tight" />
          {activeChapter ? (
            <div className="text-[10px] text-stone-400 leading-tight truncate mt-0.5">
              {activeChapter.chapter.title}
            </div>
          ) : (
            getArtistName(playingFile) && (
              <div className="text-[10px] text-stone-400 leading-tight truncate mt-0.5">
                {getArtistName(playingFile)}
              </div>
            )
          )}
        </div>

        {/* Morphing circle visualizer on the right */}
        <div className="shrink-0 flex items-center justify-center ml-2 pointer-events-auto">
          <Waveform isPaused={isPaused} />
        </div>
      </motion.div>

      {/* Bottom controls row — grid keeps play centered when volume expands */}
      <div className="absolute bottom-1.5 left-3 right-3 h-10 grid grid-cols-[auto_1fr_auto] items-center gap-2 z-10 pointer-events-none">
        {/* Left: Volume Slider Wrapper */}
        <div className="pointer-events-auto flex items-center justify-start min-w-0">
          <div
            onMouseEnter={() => setIsVolumeHovered(true)}
            onMouseLeave={() => setIsVolumeHovered(false)}
            className={`relative z-20 flex items-center group/vol shrink-0 ${isUltraCompact ? "w-6 h-6" : "w-8 h-8"} justify-center`}
          >
            <button
              onClick={() => {
                if (mediaRef.current) {
                  const nextMuted = !isMuted;
                  mediaRef.current.muted = nextMuted;
                  setIsMuted(nextMuted);
                }
              }}
              className={`text-stone-400 hover:text-white transition-colors active:scale-95 flex items-center justify-center ${outerBtnSize} z-30`}
              data-tooltip={isMuted ? "Unmute" : "Mute"}
              aria-label={isMuted ? "Unmute" : "Mute"}
            >
              <VolumeIcon size={outerIconSize} level={volumeLabel / 100} muted={isMuted} />
            </button>
            {/* Sliding range input overlays sibling buttons */}
            <div className={`absolute ${isUltraCompact ? "left-6" : "left-8"} top-1/2 -translate-y-1/2 w-0 overflow-hidden group-hover/vol:w-20 transition-all duration-300 ease-out flex items-center h-8 pl-2 z-20 pointer-events-none group-hover/vol:pointer-events-auto`}>
              <Slider
                label="Volume"
                level={isMuted ? 0 : volumeLabel / 100}
                onChange={(level) => {
                  const val = Math.round(level * 100);
                  if (mediaRef.current) {
                    setIsMuted(false);
                    setVolumeLabel(val);
                    localStorage.setItem("miniplayer-volume", (val / 100).toString());
                    applyMediaOutputState(
                      mediaRef.current,
                      (val / 100) * endFadeGainRef.current,
                      false,
                    );
                  }
                }}
                thumbFill="#1D1613"
                className="w-16 shrink-0"
              />
            </div>
          </div>
        </div>

        {/* Center Cluster: Shuffle, Rewind, Play/Pause, Forward, Loop */}
        <div className={`pointer-events-auto flex items-center justify-center justify-self-center ${buttonSpacing}`}>
          {/* 1. Shuffle */}
          <button
            type="button"
            onClick={toggleShuffle}
            className={`relative z-10 transition-all duration-300 ease-out active:scale-90 p-1 flex items-center justify-center ${controlBtnSize} shrink-0 ${isShuffling ? "text-[color:var(--accent)]" : "text-stone-400 hover:text-white"} ${isVolumeHovered ? "opacity-0 invisible pointer-events-none" : "opacity-100 visible"}`}
            data-tooltip={isShuffling ? "Disable shuffle" : "Shuffle"}
            aria-label={isShuffling ? "Disable shuffle" : "Shuffle"}
          >
            <ShuffleIcon on={isShuffling} size={controlIconWidth} />
          </button>

          {/* 2. Rewind 15s */}
          <button
            onClick={() => seek(-15)}
            className={`relative z-10 text-stone-400 hover:text-white transition-all duration-300 ease-out active:scale-90 flex items-center justify-center ${controlBtnSize} shrink-0 ${isVolumeHovered ? "opacity-0 invisible pointer-events-none" : "opacity-100 visible"}`}
            data-tooltip="Rewind 15s"
            aria-label="Rewind 15s"
          >
            <BladeIcon name="rewind" size={rewindForwardIconWidth} />
          </button>

          {/* 3. Play/Pause (Spotify style circle, using accent color) */}
          <button
            onClick={togglePlay}
            className={`relative z-10 bg-[color:var(--accent)] hover:brightness-110 text-stone-950 transition-all duration-300 active:scale-95 flex items-center justify-center ${playBtnSize} rounded-full shrink-0`}
            data-tooltip={isPaused ? "Play" : "Pause"}
            aria-label={isPaused ? "Play" : "Pause"}
          >
            <PlayPauseMorphIcon playing={!isPaused} size={playIconSize} className={isPaused ? "ml-0.5" : undefined} />
          </button>

          {/* 4. Forward 15s */}
          <button
            onClick={() => seek(15)}
            className={`relative z-10 text-stone-400 hover:text-white transition-all duration-300 active:scale-90 flex items-center justify-center ${controlBtnSize} shrink-0`}
            data-tooltip="Forward 15s"
            aria-label="Forward 15s"
          >
            <BladeIcon name="forward" size={rewindForwardIconWidth} />
          </button>

          {/* 5. Loop */}
          <button
            onClick={cycleLoop}
            className={`relative z-10 transition-all p-1 active:scale-90 flex items-center justify-center ${controlBtnSize} shrink-0 ${loopMode !== "off" ? 'text-[color:var(--accent)]' : 'text-stone-400 hover:text-white'}`}
            data-tooltip={loopModeAriaLabel(loopMode)}
            aria-label={loopModeAriaLabel(loopMode)}
          >
            <LoopModeSwapIcon mode={loopMode} size={controlIconWidth} />
          </button>
        </div>

        {/* Right: Export / Back-to-main */}
        <div className={`pointer-events-auto flex items-center justify-end ${isUltraCompact ? "w-6" : "w-8"}`}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void sendBackToMain();
            }}
            className={`relative z-10 text-stone-400 hover:text-white transition-colors flex items-center justify-center ${outerBtnSize} shrink-0`}
            data-tooltip="Back to Library"
            aria-label="Back to Library"
          >
            <ExternalLink size={outerIconSize} />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
