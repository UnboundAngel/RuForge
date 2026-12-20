import { useCallback, useEffect, useRef, useState } from "react";
import type { SectionLoop } from "../player/ScrubLoopRange";
import type { PlayerCore } from "./types";

export function useSectionLoop({ file, mediaRef, isPaused, audioDelegated }: PlayerCore, scrubDuration: number) {
  const [sectionLoop, setSectionLoop] = useState<SectionLoop | null>(null);
  const sectionLoopRef = useRef(sectionLoop);
  sectionLoopRef.current = sectionLoop;
  useEffect(() => {
    setSectionLoop(null);
  }, [file.path]);

  const sectionLoopActive = sectionLoop?.end != null;
  useEffect(() => {
    if (!sectionLoopActive || isPaused || audioDelegated) return;
    let prev = mediaRef.current?.currentTime ?? 0;
    let raf = 0;
    const tick = () => {
      const vid = mediaRef.current;
      const loop = sectionLoopRef.current;
      if (vid && loop?.end != null) {
        const now = vid.currentTime;
        // Only a playhead crossing the end loops back, so seeking past it on purpose escapes the loop.
        if (prev < loop.end && now >= loop.end) vid.currentTime = loop.start;
        prev = vid.currentTime;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sectionLoopActive, isPaused, audioDelegated, mediaRef]);

  const cycleSectionLoop = useCallback(() => {
    const vid = mediaRef.current;
    if (!vid || scrubDuration <= 0) return;
    const t = vid.currentTime;
    const loop = sectionLoopRef.current;
    if (!loop) {
      setSectionLoop({ start: t, end: null });
      return;
    }
    if (loop.end == null) {
      const start = Math.min(loop.start, t);
      const end = Math.min(scrubDuration, Math.max(loop.start, t, start + 0.5));
      setSectionLoop({ start, end });
      vid.currentTime = start;
      return;
    }
    setSectionLoop(null);
  }, [scrubDuration, mediaRef]);

  return { sectionLoop, setSectionLoop, sectionLoopRef, cycleSectionLoop };
}
