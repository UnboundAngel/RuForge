import { useCallback } from "react";
import { reconnectAnalyserPlaybackRoute } from "@/audioAnalyserGraph";
import type { CrossfadeAbortReason } from "../musicCrossfade";
import type { CrossfadeRefs } from "./crossfadeRefs";

type Params = {
  refs: CrossfadeRefs;
  getPrimary: () => HTMLAudioElement | null;
  abortCrossfade: (reason?: CrossfadeAbortReason) => void;
  applyPrimaryOutput: () => void;
  startRampLoop: () => void;
  stopRampLoop: () => void;
  isDraggingRef: React.MutableRefObject<boolean>;
  scrubGenerationRef: React.MutableRefObject<number>;
  duration: number;
  setCurrentTime: (t: number) => void;
  setPaused: (v: boolean) => void;
};

export function useMusicTransport({
  refs,
  getPrimary,
  abortCrossfade,
  applyPrimaryOutput,
  startRampLoop,
  stopRampLoop,
  isDraggingRef,
  scrubGenerationRef,
  duration,
  setCurrentTime,
  setPaused,
}: Params) {
  const { phaseRef, rampStartMsRef, rampPausedElapsedRef, outgoingElRef } = refs;

  const togglePlay = useCallback(() => {
    scrubGenerationRef.current += 1;
    isDraggingRef.current = false;
    const el = getPrimary();
    if (!el) return;

    if (el.paused) {
      reconnectAnalyserPlaybackRoute(el);
      if (phaseRef.current === "overlapping" && rampPausedElapsedRef.current != null) {
        rampStartMsRef.current = performance.now() - rampPausedElapsedRef.current;
        rampPausedElapsedRef.current = null;
        const outgoing = outgoingElRef.current;
        void outgoing?.play().catch(() => {});
        startRampLoop();
      }
      applyPrimaryOutput();
      void el.play().then(() => setPaused(false)).catch(() => setPaused(true));
    } else {
      if (phaseRef.current === "overlapping") {
        stopRampLoop();
        rampPausedElapsedRef.current = performance.now() - rampStartMsRef.current;
        outgoingElRef.current?.pause();
      }
      el.pause();
      setPaused(true);
    }
  }, [
    applyPrimaryOutput,
    getPrimary,
    startRampLoop,
    stopRampLoop,
    isDraggingRef,
    outgoingElRef,
    phaseRef,
    rampPausedElapsedRef,
    rampStartMsRef,
    scrubGenerationRef,
    setPaused,
  ]);

  const seek = useCallback((seconds: number) => {
    const el = getPrimary();
    if (!el) return;
    if (phaseRef.current !== "idle") abortCrossfade("user-seek");
    el.currentTime = seconds;
    setCurrentTime(seconds);
  }, [abortCrossfade, getPrimary, phaseRef, setCurrentTime]);

  const skipBySeconds = useCallback((delta: number) => {
    const el = getPrimary();
    if (!el) return;
    if (phaseRef.current !== "idle") abortCrossfade("user-seek");
    const max = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : duration;
    const next = Math.max(0, Math.min(max || 0, el.currentTime + delta));
    el.currentTime = next;
    setCurrentTime(next);
  }, [abortCrossfade, duration, getPrimary, phaseRef, setCurrentTime]);

  return { togglePlay, seek, skipBySeconds };
}
