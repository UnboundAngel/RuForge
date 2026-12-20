import { useCallback, useEffect, useRef } from "react";
import { peekAnalyserGraph } from "@/audioAnalyserGraph";
import type { CrossfadeAbortReason, CrossfadePhase } from "../musicCrossfade";

const DUCK_OUT_SEC = 0.008;
const DUCK_IN_SEC = 0.012;

export function useMusicScrub(
  getPrimary: () => HTMLAudioElement | null,
  phaseRef: React.MutableRefObject<CrossfadePhase>,
  abortCrossfade: (reason?: CrossfadeAbortReason) => void,
  duration: number,
  setCurrentTime: (t: number) => void,
) {
  const isDraggingRef = useRef(false);
  const scrubGenerationRef = useRef(0);

  const beginScrub = useCallback(() => {
    isDraggingRef.current = true;
  }, []);

  const releaseScrub = useCallback((seconds: number) => {
    const el = getPrimary();
    const finishDrag = () => {
      isDraggingRef.current = false;
    };
    if (!el) {
      finishDrag();
      return;
    }

    if (phaseRef.current !== "idle") abortCrossfade("user-seek");

    const max =
      Number.isFinite(el.duration) && el.duration > 0 ? el.duration : duration;
    const clamped = Math.max(0, Math.min(max || 0, seconds));
    const capturedGen = scrubGenerationRef.current;

    const rampGainBackIn = () => {
      if (scrubGenerationRef.current !== capturedGen) return;
      const graph = peekAnalyserGraph(el);
      if (!graph) return;
      const { gain, ctx } = graph;
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(1, ctx.currentTime + DUCK_IN_SEC);
    };

    const performSeek = () => {
      if (scrubGenerationRef.current !== capturedGen) {
        finishDrag();
        return;
      }
      el.currentTime = clamped;
      setCurrentTime(clamped);

      const onSeeked = () => {
        el.removeEventListener("seeked", onSeeked);
        if (scrubGenerationRef.current !== capturedGen) {
          finishDrag();
          return;
        }
        rampGainBackIn();
        finishDrag();
      };

      if (el.seeking) {
        el.addEventListener("seeked", onSeeked);
        return;
      }

      requestAnimationFrame(() => {
        if (scrubGenerationRef.current !== capturedGen) {
          finishDrag();
          return;
        }
        if (el.seeking) {
          el.addEventListener("seeked", onSeeked);
        } else {
          rampGainBackIn();
          finishDrag();
        }
      });
    };

    const graph = peekAnalyserGraph(el);
    if (graph) {
      const { gain, ctx } = graph;
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + DUCK_OUT_SEC);
      window.setTimeout(performSeek, DUCK_OUT_SEC * 1000);
    } else {
      performSeek();
    }
  }, [abortCrossfade, duration, getPrimary, phaseRef, setCurrentTime]);

  useEffect(() => {
    const clearStuckDrag = () => {
      scrubGenerationRef.current += 1;
      isDraggingRef.current = false;
      const el = getPrimary();
      const graph = el ? peekAnalyserGraph(el) : null;
      if (graph) {
        const { gain, ctx } = graph;
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setValueAtTime(1, ctx.currentTime);
      }
    };
    window.addEventListener("blur", clearStuckDrag);
    window.addEventListener("pointercancel", clearStuckDrag);
    document.addEventListener("visibilitychange", clearStuckDrag);
    return () => {
      window.removeEventListener("blur", clearStuckDrag);
      window.removeEventListener("pointercancel", clearStuckDrag);
      document.removeEventListener("visibilitychange", clearStuckDrag);
    };
  }, [getPrimary]);

  return { isDraggingRef, scrubGenerationRef, beginScrub, releaseScrub };
}
