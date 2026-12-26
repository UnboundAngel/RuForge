import { motion, AnimatePresence } from "motion/react";
import { ScrollText } from "@/components/icons/blade/icons";
import { BladeIcon } from "@/components/icons/blade/BladeIcon";
import { VolumeIcon } from "@/components/icons/blade/BladeControlIcons";
import { PlayPauseMorphIcon } from "@/components/ui/PlayPauseMorphIcon";
import { LoopModeSwapIcon } from "@/components/ui/LoopModeSwapIcon";
import { DescriptionText } from "@/components/player/DescriptionText";
import { formatDuration } from "@/components/downloader/downloaderFormat";
import { loopModeAriaLabel } from "@/playbackLoopStorage";
import { Tooltip } from "./MiniPrimitives";
import { MiniScrubStrip } from "./MiniScrubStrip";
import { MiniSubtitleButton } from "./MiniSubtitleButton";
import type { MiniPlaybackCore } from "./useMiniPlaybackCore";
import type { useMiniScrub } from "./useMiniScrub";
import type { useMiniSponsorBlock } from "./useMiniSponsorBlock";
import type { useMiniSubtitles } from "./useMiniSubtitles";
import type { useMiniDescription } from "./useMiniDescription";

export function MiniLargePanel({
  core,
  scrub,
  sponsor,
  subs,
  desc,
  isMini,
  isNarrow,
  isSmallMode,
  ghostMode,
  controlsVisible,
  setIsHovering,
  setIsGalleryHovered,
}: {
  core: MiniPlaybackCore;
  scrub: ReturnType<typeof useMiniScrub>;
  sponsor: ReturnType<typeof useMiniSponsorBlock>;
  subs: ReturnType<typeof useMiniSubtitles>;
  desc: ReturnType<typeof useMiniDescription>;
  isMini: boolean;
  isNarrow: boolean;
  isSmallMode: boolean;
  ghostMode: boolean;
  controlsVisible: boolean;
  setIsHovering: (v: boolean) => void;
  setIsGalleryHovered: (v: boolean) => void;
}) {
  const {
    playingAudioOnly,
    isPaused,
    isMuted,
    volumeLabel,
    loopMode,
    currentTime,
    togglePlay,
    seek,
    cycleLoop,
    seekToTimeSeconds,
  } = core;
  const { scrubDuration } = sponsor;
  const {
    descriptionOpen,
    setDescriptionOpen,
    controlsStackHeight,
    attachControlsStack,
    descriptionText,
    descriptionLoading,
    descriptionViews,
    descriptionDate,
  } = desc;

  return (
    <motion.div
      key="large"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="absolute inset-0 pointer-events-none"
    >
      <AnimatePresence>
        {descriptionOpen && !ghostMode && !playingAudioOnly && (
          <motion.div
            key="mini-description"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={`absolute inset-x-0 top-0 z-[15] flex flex-col bg-black/80 backdrop-blur-xl pointer-events-auto ${isMini ? "pt-11" : "pt-12"}`}
            // Runs 24px under the stack so its rounded top corners sit over this fill, not the window behind.
            style={{ bottom: Math.max(0, controlsStackHeight - 24) }}
            // The window wheel handler turns scrolling into volume.
            onWheel={(e) => e.stopPropagation()}
          >
            <div
              className={`rf-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto [mask-image:linear-gradient(to_bottom,transparent,black_10px,black_calc(100%-28px),transparent)] ${isMini ? "px-4" : "px-6"} mb-6 pb-8 pt-3`}
            >
              <DescriptionText
                text={descriptionText}
                loading={descriptionLoading}
                viewCount={descriptionViews}
                uploadDate={descriptionDate}
                durationSec={scrubDuration}
                onSeek={seekToTimeSeconds}
                compact
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {controlsVisible && (
      <motion.div
        key="large-controls"
        ref={attachControlsStack}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ type: "spring", damping: 30, stiffness: 200 }}
        className={`absolute bottom-0 left-0 right-0 bg-black/60 backdrop-blur-xl rounded-t-[24px] ${isMini ? 'py-2.5 px-4 space-y-3' : isNarrow ? 'py-3.5 px-5 space-y-3.5' : 'py-4 px-6 space-y-4'} flex flex-col border-t border-white/5 shadow-2xl z-20 pointer-events-auto`}
        onMouseEnter={() => {
          setIsHovering(true);
          if (isPaused) setIsGalleryHovered(true);
        }}
      >
        {/* True Squiggly Line Progress Area */}
        <MiniScrubStrip core={core} scrub={scrub} sponsor={sponsor} isMini={isMini} />

        <div className="flex items-center justify-between">
          <div className={`flex items-center ${isMini ? 'space-x-3' : 'space-x-4'}`}>
            <Tooltip text="Rewind 15s" disabled={isSmallMode}>
              <button onClick={() => seek(-15)} className="text-stone-400 transition" onMouseEnter={(e) => e.currentTarget.style.color = 'var(--accent)'} onMouseLeave={(e) => e.currentTarget.style.color = ''}><BladeIcon name="rewind" size={isMini ? 16 : 22} /></button>
            </Tooltip>

            <Tooltip text={isPaused ? "Play" : "Pause"} disabled={isSmallMode}>
              <button onClick={togglePlay} className="text-[color:var(--accent)] transition" onMouseEnter={(e) => e.currentTarget.style.color = 'var(--accent)'} onMouseLeave={(e) => e.currentTarget.style.color = ''}><PlayPauseMorphIcon playing={!isPaused} size={isMini ? 16 : 20} /></button>
            </Tooltip>

            <Tooltip text="Forward 15s" disabled={isSmallMode}>
              <button onClick={() => seek(15)} className="text-stone-400 transition" onMouseEnter={(e) => e.currentTarget.style.color = 'var(--accent)'} onMouseLeave={(e) => e.currentTarget.style.color = ''}><BladeIcon name="forward" size={isMini ? 16 : 22} /></button>
            </Tooltip>

            <Tooltip text={loopModeAriaLabel(loopMode)} disabled={isSmallMode}>
              <button
                onClick={cycleLoop}
                className={`transition-all p-1 rounded-lg ${loopMode !== "off" ? 'text-[color:var(--accent)] bg-[color:var(--accent)]/10' : 'text-stone-400 hover:text-white'}`}
              >
                <LoopModeSwapIcon mode={loopMode} size={isMini ? 16 : 20} />
              </button>
            </Tooltip>

            {/* Subtitles Toggle */}
            {!playingAudioOnly && subs.subtitleTracks.length > 0 && (
              <MiniSubtitleButton subs={subs} isSmallMode={isSmallMode} isMini={isMini} />
            )}

            {!playingAudioOnly && (
              <Tooltip text="Description" disabled={isSmallMode}>
                <button
                  type="button"
                  onClick={() => setDescriptionOpen((open) => !open)}
                  className={`transition-all p-1 rounded-lg active:scale-90 ${descriptionOpen ? 'text-[color:var(--accent)] bg-[color:var(--accent)]/10' : 'text-stone-400 hover:text-white'}`}
                  aria-label="Description"
                >
                  <ScrollText size={isMini ? 16 : 20} />
                </button>
              </Tooltip>
            )}
          </div>
          <div className={`${isMini ? "text-[8px]" : "text-[10px]"} font-bold text-stone-500 tracking-wider tabular-nums`}>
            <span className="text-stone-300">{formatDuration(currentTime)}</span>
            <span className="text-stone-600 mx-1">/</span>
            <span>{scrubDuration > 0 ? formatDuration(scrubDuration) : "0:00"}</span>
          </div>
          <div className={`flex items-center ${isMini ? 'space-x-1.5' : 'space-x-2'} text-stone-500`}>
            <div className={`flex items-center ${isMini ? 'space-x-1' : 'space-x-2'}`}>
              <VolumeIcon
                size={isMini ? 12 : 16}
                muted={isMuted}
                level={volumeLabel / 100}
                className={isMuted ? "text-[color:var(--accent)] opacity-50" : undefined}
              />
              <span className={`${isMini ? 'text-[8px]' : 'text-[10px]'} font-bold`}>{isMuted ? "MUTED" : `${volumeLabel}%`}</span>
            </div>
          </div>
        </div>
      </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
