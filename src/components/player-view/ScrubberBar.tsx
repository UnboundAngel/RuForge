import type { Dispatch, SetStateAction } from "react";
import { AnimatePresence } from "motion/react";
import type { Chapter } from "../../types";
import { ChapterScrubber } from "../player/ChapterScrubber";
import { ScrubHoverPreview } from "../player/ScrubHoverPreview";
import { ScrubLoopRange, type SectionLoop } from "../player/ScrubLoopRange";
import { ScrubHeatmap, type HeatmapPoint } from "../player/ScrubHeatmap";
import { SponsorBlockScrubOverlay } from "../player/SponsorBlockScrubOverlay";
import { formatTime } from "./formatTime";
import type { useScrubberGeometry } from "./useScrubberGeometry";
import type { usePlayerSponsorBlock } from "./usePlayerSponsorBlock";
import type { useLocalMediaExtras } from "./useLocalMediaExtras";

export function ScrubberBar({
  geo,
  isScrubbing,
  onMouseDown,
  heatmap,
  mostReplayed,
  scrubDuration,
  playedBarPercent,
  chapters,
  duration,
  fileDuration,
  currentTime,
  buffered,
  sponsorBlockEnabled,
  scrubOverlay,
  sectionLoop,
  onSectionLoopChange,
}: {
  geo: ReturnType<typeof useScrubberGeometry>;
  isScrubbing: boolean;
  onMouseDown: (e: React.MouseEvent) => void;
  heatmap: HeatmapPoint[];
  mostReplayed: ReturnType<typeof useLocalMediaExtras>["mostReplayed"];
  scrubDuration: number;
  playedBarPercent: number;
  chapters: Chapter[] | null;
  duration: number;
  fileDuration: number;
  currentTime: number;
  buffered: number;
  sponsorBlockEnabled: boolean;
  scrubOverlay: ReturnType<typeof usePlayerSponsorBlock>["scrubOverlay"];
  sectionLoop: SectionLoop | null;
  onSectionLoopChange: Dispatch<SetStateAction<SectionLoop | null>>;
}) {
  const {
    scrubberHoverPos,
    isHoveringScrubber,
    onScrubberMouseMove,
    onScrubberMouseLeave,
    attachScrubber,
    scrubberThumbs,
    loopPercentForTime,
    loopMarkerExpandedAt,
    loopTimeForClientX,
  } = geo;
  return (
    <div
      ref={attachScrubber}
      className={`relative z-10 w-full min-w-0 max-w-full cursor-pointer group/scrubber py-2 pointer-events-auto ${isScrubbing ? "cursor-grabbing" : ""}`}
      onMouseDown={onMouseDown}
      onMouseMove={onScrubberMouseMove}
      onMouseLeave={onScrubberMouseLeave}
    >
      {heatmap.length > 1 && scrubDuration > 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[calc(0.5rem+13px)] h-5">
          <ScrubHeatmap
            points={heatmap}
            percentForTime={loopPercentForTime}
            playedPercent={playedBarPercent}
            visible={isHoveringScrubber || isScrubbing}
          />
        </div>
      )}
      {chapters && chapters.length >= 2 && (duration > 0 || fileDuration > 0) ? (
        <ChapterScrubber
          chapters={chapters}
          duration={duration > 0 ? duration : fileDuration}
          currentTime={currentTime}
          bufferedPercent={buffered}
          playedPercent={playedBarPercent}
          hoverPercent={isHoveringScrubber ? scrubberHoverPos : null}
          isHovering={isHoveringScrubber}
          isScrubbing={isScrubbing}
          scrubberThumbs={scrubberThumbs}
          formatTime={formatTime}
          overlay={sponsorBlockEnabled ? scrubOverlay : undefined}
          mostReplayed={mostReplayed}
          loopRange={sectionLoop?.end != null ? { start: sectionLoop.start, end: sectionLoop.end } : null}
        />
      ) : (
        <div className="relative flex h-3 w-full items-end overflow-visible">
          <div
            className={`rf-scrub-groove h-1.5 w-full origin-bottom rounded-full relative transition-transform duration-150 ${isScrubbing || isHoveringScrubber ? "scale-y-[2]" : ""} overflow-hidden`}
          >
            {sponsorBlockEnabled && scrubDuration > 0 && scrubOverlay && (
              <SponsorBlockScrubOverlay duration={scrubDuration} overlay={scrubOverlay} />
            )}
            <div className="rf-scrub-buffered absolute top-0 left-0 h-full rounded-full" style={{ width: `${buffered}%` }} />
            {isHoveringScrubber && (
              <div className="rf-scrub-hover absolute top-0 left-0 h-full rounded-full pointer-events-none" style={{ width: `${scrubberHoverPos}%` }} />
            )}
            <div className="rf-scrub-played absolute top-0 left-0 h-full rounded-full" style={{ width: `${playedBarPercent}%` }} />
            {sectionLoop?.end != null && scrubDuration > 0 && (
              <div
                className="rf-scrub-loop-band absolute inset-y-0 pointer-events-none"
                style={{
                  left: `${(sectionLoop.start / scrubDuration) * 100}%`,
                  width: `${((sectionLoop.end - sectionLoop.start) / scrubDuration) * 100}%`,
                }}
              />
            )}
          </div>
          <div
            className="rf-scrub-knob absolute w-3.5 h-3.5 rounded-full pointer-events-none z-20"
            style={{
              left: `${playedBarPercent}%`,
              bottom: isHoveringScrubber || isScrubbing ? 6 : 3,
              transform: `translate(-50%, 50%) scale(${isHoveringScrubber || isScrubbing ? 1 : 0})`,
            }}
          />
          {isHoveringScrubber && isFinite(duration) && duration > 0 && (
            <AnimatePresence>
              <ScrubHoverPreview
                hoverTimeSec={(scrubberHoverPos / 100) * duration}
                duration={duration}
                spritePaths={scrubberThumbs}
                formatTime={formatTime}
                cursorPercent={scrubberHoverPos}
                sbOverlay={
                  sponsorBlockEnabled
                    ? scrubOverlay
                    : undefined
                }
                mostReplayed={mostReplayed}
              />
            </AnimatePresence>
          )}
        </div>
      )}
      {sectionLoop && scrubDuration > 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-2 top-2">
          <ScrubLoopRange
            loop={sectionLoop}
            percentForTime={loopPercentForTime}
            timeForClientX={loopTimeForClientX}
            onChange={onSectionLoopChange}
            formatTime={formatTime}
            expandedAt={loopMarkerExpandedAt}
          />
        </div>
      )}
    </div>
  );
}
