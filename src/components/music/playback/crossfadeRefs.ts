import { useRef } from "react";
import type { CrossfadePhase, PendingCrossfade } from "../musicCrossfade";

export function elReady(el: HTMLAudioElement): boolean {
  return el.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA;
}

/** Mutable crossfade state shared by the ramp, commit and engine hooks. */
export function useCrossfadeRefs() {
  const primaryPathRef = useRef<string | null>(null);
  const primaryIsARef = useRef(true);
  const phaseRef = useRef<CrossfadePhase>("idle");
  const pendingRef = useRef<PendingCrossfade | null>(null);
  const generationRef = useRef(0);
  const committingRef = useRef(false);
  const transitionFromPathRef = useRef<string | null>(null);
  const secondaryReadyRef = useRef(false);
  const primaryGainRef = useRef(1);
  const secondaryGainRef = useRef(0);
  const rampStartMsRef = useRef(0);
  const rampPausedElapsedRef = useRef<number | null>(null);
  const rampRafRef = useRef<number | null>(null);
  const outgoingElRef = useRef<HTMLAudioElement | null>(null);
  return {
    primaryPathRef,
    primaryIsARef,
    phaseRef,
    pendingRef,
    generationRef,
    committingRef,
    transitionFromPathRef,
    secondaryReadyRef,
    primaryGainRef,
    secondaryGainRef,
    rampStartMsRef,
    rampPausedElapsedRef,
    rampRafRef,
    outgoingElRef,
  };
}

export type CrossfadeRefs = ReturnType<typeof useCrossfadeRefs>;
