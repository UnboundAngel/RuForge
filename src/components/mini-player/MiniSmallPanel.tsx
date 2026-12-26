import { motion } from "motion/react";
import { BladeIcon } from "@/components/icons/blade/BladeIcon";
import { PlayPauseMorphIcon } from "@/components/ui/PlayPauseMorphIcon";
import { LoopModeSwapIcon } from "@/components/ui/LoopModeSwapIcon";
import { SponsorBlockScrubOverlay } from "@/components/player/SponsorBlockScrubOverlay";
import { loopModeAriaLabel } from "@/playbackLoopStorage";
import type { MediaFile } from "@/types";
import { MarqueeText } from "./MiniPrimitives";
import { Waveform } from "./MiniWaveform";
import type { MiniPlaybackCore } from "./useMiniPlaybackCore";
import type { useMiniScrub } from "./useMiniScrub";
import type { useMiniSponsorBlock } from "./useMiniSponsorBlock";

export function MiniSmallPanel({
  playingFile,
  core,
  scrub,
  sponsor,
  winWidth,
}: {
  playingFile: MediaFile;
  core: MiniPlaybackCore;
  scrub: ReturnType<typeof useMiniScrub>;
  sponsor: ReturnType<typeof useMiniSponsorBlock>;
  winWidth: number;
}) {
  const { isPaused, buffered, loopMode, togglePlay, seek, cycleLoop } = core;
  const { handleScrubberBarMouseDown, scrubBarProgressPct } = scrub;
  const { sponsorBlock, scrubDuration, sbOverlayActive } = sponsor;

  return (
    <motion.div
      key="small"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 12 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="absolute inset-0 pl-[min(42%,9.5rem)] pr-6 flex flex-col justify-center pointer-events-none"
    >
       <div className="flex items-center justify-between mb-2">
          <div className="min-w-0 flex-1 mr-4">
            <MarqueeText text={playingFile.name} className="text-[11px] font-black text-stone-100/95 uppercase tracking-widest" />
          </div>
          <Waveform isPaused={isPaused} mutedBars />
       </div>
       <div className="w-full h-1.5 bg-white/25 rounded-full relative overflow-hidden mb-4 pointer-events-auto cursor-pointer" onMouseDown={handleScrubberBarMouseDown}>
          {sbOverlayActive && (
            <SponsorBlockScrubOverlay
              duration={scrubDuration}
              overlay={sponsorBlock.scrubOverlay}
            />
          )}
          <div className="absolute top-0 left-0 h-full bg-white/35 rounded-full" style={{ width: `${buffered}%` }} />
          <div
             className="absolute top-0 left-0 h-full bg-[color:var(--accent)] rounded-full shadow-[0_0_10px_color-mix(in_srgb,var(--accent),transparent_55%)]"
             style={{ width: `${scrubBarProgressPct}%` }}
          />
       </div>
       <div className={`flex items-center justify-center ${winWidth < 380 ? 'space-x-4' : 'space-x-8'} text-stone-200 pointer-events-auto transition-all`}>
          <button onClick={() => seek(-15)} className="text-stone-400 hover:text-[color:var(--accent)] transition-all active:scale-90">
            <BladeIcon name="rewind" size={winWidth < 380 ? 18 : 22} />
          </button>
          <button onClick={togglePlay} className="text-[color:var(--accent)] active:scale-90 transition-all"><PlayPauseMorphIcon playing={!isPaused} size={winWidth < 380 ? 20 : 24} /></button>
          <button onClick={() => seek(15)} className="text-stone-400 hover:text-[color:var(--accent)] transition-all active:scale-90">
            <BladeIcon name="forward" size={winWidth < 380 ? 18 : 22} />
          </button>
          <button
            onClick={cycleLoop}
            className={`transition-all p-1 rounded-lg active:scale-90 ${loopMode !== "off" ? 'text-[color:var(--accent)] bg-[color:var(--accent)]/10' : 'opacity-40 hover:opacity-100'}`}
            data-tooltip={loopModeAriaLabel(loopMode)}
            aria-label={loopModeAriaLabel(loopMode)}
          >
            <LoopModeSwapIcon mode={loopMode} size={winWidth < 380 ? 16 : 20} />
          </button>
       </div>
    </motion.div>
  );
}
