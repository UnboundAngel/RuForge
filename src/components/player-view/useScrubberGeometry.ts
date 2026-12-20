import { useCallback, useEffect, useMemo, useState, type RefObject } from "react";
import type { Chapter } from "../../types";
import { useScrubberThumbs } from "../../useScrubberThumbs";
import { useScrubberHover } from "../../hooks/useScrubberHover";
import {
  chapterAtTime,
  scrubberPercentForTime,
  timeForScrubberClientX,
  timeForScrubberPercent,
} from "../../chapters";
import type { PlayerCore } from "./types";

export function useScrubberGeometry(
  { file, audioOnly, duration }: PlayerCore,
  scrubberRef: RefObject<HTMLDivElement | null>,
  chapters: Chapter[] | null,
  scrubDuration: number,
  isScrubbing: boolean,
) {
  const { hoverPercent: scrubberHoverPos, isHovering: isHoveringScrubber, onMouseMove: onScrubberMouseMove, onMouseLeave: onScrubberMouseLeave } = useScrubberHover(scrubberRef);
  const [scrubberBarWidthPx, setScrubberBarWidthPx] = useState(0);
  // The scrubber unmounts whenever the controls hide: measure each element it mounts as, and drop hover
  // state on unmount since no mouseleave fires for a removed element.
  const [scrubberEl, setScrubberEl] = useState<HTMLDivElement | null>(null);
  const attachScrubber = useCallback(
    (el: HTMLDivElement | null) => {
      scrubberRef.current = el;
      setScrubberEl(el);
      if (!el) onScrubberMouseLeave();
    },
    [onScrubberMouseLeave, scrubberRef],
  );
  useEffect(() => {
    if (!scrubberEl) return;
    const sync = () => setScrubberBarWidthPx(scrubberEl.getBoundingClientRect().width);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(scrubberEl);
    return () => ro.disconnect();
  }, [scrubberEl]);

  const spriteHover = useMemo(() => {
    if (!isHoveringScrubber) return null;
    const dur =
      isFinite(duration) && duration > 0
        ? duration
        : file.duration > 0
          ? file.duration
          : 0;
    if (!isFinite(dur) || dur <= 0) return null;
    const hoverTimeSec =
      chapters && chapters.length >= 2 && scrubberBarWidthPx > 0
        ? timeForScrubberPercent(chapters, dur, scrubberHoverPos, scrubberBarWidthPx)
        : (scrubberHoverPos / 100) * dur;
    return { hoverTimeSec, isActive: true as const };
  }, [
    isHoveringScrubber,
    scrubberHoverPos,
    duration,
    file.duration,
    chapters,
    scrubberBarWidthPx,
  ]);

  const scrubberThumbs = useScrubberThumbs(file.path, {
    audioOnly,
    allowGenerate: false,
    initialPaths: file.scrubSpritePaths,
    scrubSpritesComplete: file.scrubSpritesComplete,
    spriteHover,
  });

  const loopPercentForTime = useCallback(
    (t: number) => {
      if (scrubDuration <= 0) return 0;
      return chapters && chapters.length >= 2
        ? scrubberPercentForTime(chapters, scrubDuration, t, scrubberBarWidthPx)
        : (t / scrubDuration) * 100;
    },
    [chapters, scrubDuration, scrubberBarWidthPx],
  );
  const loopMarkerExpandedAt = (t: number) => {
    if (!chapters || chapters.length < 2) return isHoveringScrubber || isScrubbing;
    if (!isHoveringScrubber || scrubDuration <= 0) return false;
    const hoverT = timeForScrubberPercent(chapters, scrubDuration, scrubberHoverPos, scrubberBarWidthPx);
    return chapterAtTime(chapters, hoverT)?.index === chapterAtTime(chapters, t)?.index;
  };
  const loopTimeForClientX = (clientX: number) => {
    const rect = scrubberRef.current?.getBoundingClientRect();
    if (!rect || scrubDuration <= 0) return 0;
    return Math.min(
      scrubDuration,
      Math.max(0, timeForScrubberClientX(chapters, scrubDuration, clientX, rect.left, rect.width)),
    );
  };

  return {
    scrubberHoverPos,
    isHoveringScrubber,
    onScrubberMouseMove,
    onScrubberMouseLeave,
    attachScrubber,
    scrubberThumbs,
    loopPercentForTime,
    loopMarkerExpandedAt,
    loopTimeForClientX,
  };
}
