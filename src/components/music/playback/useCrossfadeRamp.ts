import { useCallback } from "react";
import { setAnalyserFadeCompanion } from "@/audioAnalyserGraph";
import {
  equalPowerInGain,
  equalPowerOutGain,
  OVERLAP_ABORTABLE,
  unloadAudioEl,
  type CrossfadeAbortReason,
} from "../musicCrossfade";
import type { CrossfadeRefs } from "./crossfadeRefs";

type Params = {
  refs: CrossfadeRefs;
  getPrimary: () => HTMLAudioElement | null;
  getSecondary: () => HTMLAudioElement | null;
  applyElOutput: (el: HTMLAudioElement | null, gain: number) => void;
  applyPrimaryOutput: () => void;
};

export function useCrossfadeRamp({
  refs,
  getPrimary,
  getSecondary,
  applyElOutput,
  applyPrimaryOutput,
}: Params) {
  const {
    phaseRef,
    pendingRef,
    secondaryReadyRef,
    secondaryGainRef,
    rampPausedElapsedRef,
    transitionFromPathRef,
    outgoingElRef,
    primaryGainRef,
    rampStartMsRef,
    rampRafRef,
  } = refs;

  const stopRampLoop = useCallback(() => {
    if (rampRafRef.current != null) {
      cancelAnimationFrame(rampRafRef.current);
      rampRafRef.current = null;
    }
  }, [rampRafRef]);

  const clearSecondary = useCallback(() => {
    const sec = getSecondary();
    if (!sec) return;
    unloadAudioEl(sec);
    secondaryReadyRef.current = false;
    secondaryGainRef.current = 0;
    applyElOutput(sec, 0);
  }, [applyElOutput, getSecondary, secondaryGainRef, secondaryReadyRef]);

  const abortCrossfade = useCallback((reason: CrossfadeAbortReason = "preload-cancel") => {
    if (phaseRef.current === "overlapping" && !OVERLAP_ABORTABLE.has(reason)) {
      return;
    }
    stopRampLoop();
    phaseRef.current = "idle";
    pendingRef.current = null;
    secondaryReadyRef.current = false;
    rampPausedElapsedRef.current = null;
    if (reason !== "preload-cancel") {
      transitionFromPathRef.current = null;
    }
    const outgoing = outgoingElRef.current;
    outgoingElRef.current = null;
    setAnalyserFadeCompanion(null);
    if (outgoing && outgoing !== getPrimary()) unloadAudioEl(outgoing);
    clearSecondary();
    primaryGainRef.current = 1;
    applyPrimaryOutput();
  }, [
    applyPrimaryOutput,
    clearSecondary,
    getPrimary,
    stopRampLoop,
    outgoingElRef,
    pendingRef,
    phaseRef,
    primaryGainRef,
    rampPausedElapsedRef,
    secondaryReadyRef,
    transitionFromPathRef,
  ]);

  const finishOutgoingAfterRamp = useCallback((outgoing: HTMLAudioElement | null) => {
    if (!outgoing) return;
    setAnalyserFadeCompanion(null);
    unloadAudioEl(outgoing);
    applyElOutput(outgoing, 0);
    transitionFromPathRef.current = null;
  }, [applyElOutput, transitionFromPathRef]);

  const runRampFrame = useCallback(() => {
    const pending = pendingRef.current;
    if (!pending || phaseRef.current !== "overlapping") return;
    if (rampPausedElapsedRef.current != null) return;

    const fadeSec = pending.fadeSec;
    if (fadeSec <= 0) return;

    const elapsedMs = performance.now() - rampStartMsRef.current;
    const t = Math.min(1, elapsedMs / (fadeSec * 1000));
    const outGain = equalPowerOutGain(t);
    const inGain = equalPowerInGain(t);
    primaryGainRef.current = inGain;
    secondaryGainRef.current = outGain;

    const primary = getPrimary();
    const outgoing = outgoingElRef.current;
    applyElOutput(primary, inGain);
    applyElOutput(outgoing, outGain);

    if (t >= 1) {
      stopRampLoop();
      phaseRef.current = "idle";
      pendingRef.current = null;
      finishOutgoingAfterRamp(outgoing);
      outgoingElRef.current = null;
      primaryGainRef.current = 1;
      secondaryGainRef.current = 0;
      applyElOutput(primary, 1);
      return;
    }

    rampRafRef.current = requestAnimationFrame(runRampFrame);
  }, [
    applyElOutput,
    finishOutgoingAfterRamp,
    getPrimary,
    stopRampLoop,
    outgoingElRef,
    pendingRef,
    phaseRef,
    primaryGainRef,
    rampPausedElapsedRef,
    rampRafRef,
    rampStartMsRef,
    secondaryGainRef,
  ]);

  const startRampLoop = useCallback(() => {
    stopRampLoop();
    rampPausedElapsedRef.current = null;
    rampRafRef.current = requestAnimationFrame(runRampFrame);
  }, [runRampFrame, stopRampLoop, rampPausedElapsedRef, rampRafRef]);

  return { stopRampLoop, abortCrossfade, startRampLoop };
}
