import { useEffect, useMemo } from "react";
import type { PlayerCore } from "./types";

export function useMainPlaybackValue(
  core: PlayerCore,
  handlers: {
    togglePlay: () => void;
    seekToTimeSeconds: (t: number) => void;
    beginScrubBridge: () => void;
    releaseScrubBridge: (seconds: number) => void;
  },
) {
  const { isPaused, currentTime, duration, togglePlayRef, seekToTimeRef, beginScrubRef, releaseScrubRef } = core;
  const { togglePlay, seekToTimeSeconds, beginScrubBridge, releaseScrubBridge } = handlers;

  useEffect(() => {
    togglePlayRef.current = togglePlay;
    seekToTimeRef.current = seekToTimeSeconds;
    beginScrubRef.current = beginScrubBridge;
    releaseScrubRef.current = releaseScrubBridge;
  }, [togglePlay, seekToTimeSeconds, beginScrubBridge, releaseScrubBridge, togglePlayRef, seekToTimeRef, beginScrubRef, releaseScrubRef]);

  return useMemo(
    () => ({
      paused: isPaused,
      currentTime,
      duration,
      togglePlay: () => togglePlayRef.current(),
      seek: (seconds: number) => seekToTimeRef.current(seconds),
      beginScrub: () => beginScrubRef.current(),
      releaseScrub: (seconds: number) => releaseScrubRef.current(seconds),
    }),
    [isPaused, currentTime, duration, togglePlayRef, seekToTimeRef, beginScrubRef, releaseScrubRef],
  );
}
