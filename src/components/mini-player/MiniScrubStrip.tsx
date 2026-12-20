import { AnimatePresence } from "motion/react";
import { ScrubHoverPreview } from "@/components/player/ScrubHoverPreview";
import { ChapterScrubber } from "@/components/player/ChapterScrubber";
import { SponsorBlockScrubOverlay } from "@/components/player/SponsorBlockScrubOverlay";
import { formatDuration } from "@/components/downloader/downloaderFormat";
import type { MiniPlaybackCore } from "./useMiniPlaybackCore";
import type { useMiniScrub } from "./useMiniScrub";
import type { useMiniSponsorBlock } from "./useMiniSponsorBlock";

export function MiniScrubStrip({
  core,
  scrub,
  sponsor,
  isMini,
}: {
  core: MiniPlaybackCore;
  scrub: ReturnType<typeof useMiniScrub>;
  sponsor: ReturnType<typeof useMiniSponsorBlock>;
  isMini: boolean;
}) {
  const { playingFile, duration, currentTime, buffered, scrubPreviewRatio } = core;
  const {
    chapters,
    hoverProgress,
    attachScrubStrip,
    scrubberThumbs,
    handleScrubberBarMouseDown,
    handleMouseMoveScrubber,
    handleScrubberMouseLeave,
    scrubBarProgressPct,
  } = scrub;
  const { sponsorBlock, scrubDuration, sbOverlayActive } = sponsor;

  return (
    <div
      ref={attachScrubStrip}
      className={`w-full ${isMini ? 'h-5' : 'h-8'} cursor-pointer relative group flex items-center`}
      onMouseDown={handleScrubberBarMouseDown}
      onMouseMove={handleMouseMoveScrubber}
      onMouseLeave={handleScrubberMouseLeave}
    >
      <AnimatePresence>
        {hoverProgress !== null &&
          !chapters &&
          isFinite(duration) &&
          duration > 0 && (
            <ScrubHoverPreview
              hoverTimeSec={hoverProgress * duration}
              duration={duration}
              spritePaths={scrubberThumbs}
              formatTime={formatDuration}
              cursorPercent={hoverProgress * 100}
              thumbWidth={128}
              sbOverlay={
                sbOverlayActive ? sponsorBlock.scrubOverlay : undefined
              }
            />
          )}
      </AnimatePresence>

      {chapters && chapters.length >= 2 && (duration > 0 || (playingFile?.duration ?? 0) > 0) ? (
        <ChapterScrubber
          chapters={chapters}
          duration={duration > 0 ? duration : (playingFile?.duration ?? 0)}
          currentTime={currentTime}
          bufferedPercent={buffered}
          playedPercent={scrubBarProgressPct}
          hoverPercent={hoverProgress !== null ? hoverProgress * 100 : null}
          isHovering={hoverProgress !== null}
          isScrubbing={scrubPreviewRatio !== null}
          scrubberThumbs={scrubberThumbs}
          formatTime={formatDuration}
          onMouseDown={handleScrubberBarMouseDown}
          onMouseMove={handleMouseMoveScrubber}
          onMouseLeave={handleScrubberMouseLeave}
          overlay={sbOverlayActive ? sponsorBlock.scrubOverlay : undefined}
        />
      ) : (
        <div className="relative w-full overflow-visible">
          <div
            className={`w-full rounded-full relative overflow-hidden transition-all duration-300 ${isMini ? (hoverProgress !== null || scrubPreviewRatio !== null ? 'h-3' : 'h-1.5') : (hoverProgress !== null || scrubPreviewRatio !== null ? 'h-4' : 'h-2')} rf-scrub-groove`}
          >
            {sbOverlayActive && (
              <SponsorBlockScrubOverlay
                duration={scrubDuration}
                overlay={sponsorBlock.scrubOverlay}
              />
            )}
            <div className="rf-scrub-buffered absolute top-0 left-0 h-full rounded-full" style={{ width: `${buffered}%` }} />
            {hoverProgress !== null && (
              <div className="rf-scrub-hover absolute top-0 left-0 h-full rounded-full pointer-events-none" style={{ width: `${hoverProgress * 100}%` }} />
            )}
            <div className="rf-scrub-played absolute top-0 left-0 h-full rounded-full" style={{ width: `${scrubBarProgressPct}%` }} />
          </div>
          <div
            className={`rf-scrub-knob absolute top-1/2 ${isMini ? 'w-3 h-3' : 'w-3.5 h-3.5'} rounded-full pointer-events-none z-20`}
            style={{
              left: `${scrubBarProgressPct}%`,
              transform: `translate(-50%, -50%) scale(${hoverProgress !== null || scrubPreviewRatio !== null ? 1 : 0})`,
            }}
          />
        </div>
      )}
    </div>
  );
}
