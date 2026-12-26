import { useEffect, useRef, type RefObject } from "react";

import { createNativeMediaSync, nowPlayingMeta } from "@/lib/nativeMediaControls";
import { hasNativeMediaSession } from "@/platformPaths";
import type { MediaFile } from "@/types";

const MEDIA_EVENTS = [
  "loadedmetadata",
  "durationchange",
  "play",
  "pause",
  "seeked",
  "ended",
  "timeupdate",
  "volumechange",
] as const;

export type NativeMediaSkips = {
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
};

/**
 * A mini window's report to the Windows media session: whichever window played last owns
 * the flyout and media keys, and actions come back to that window only.
 */
export function useNativeMediaSession(
  mediaRef: RefObject<HTMLMediaElement | null>,
  file: MediaFile | null,
  skips: NativeMediaSkips,
): void {
  const skipsRef = useRef(skips);
  skipsRef.current = skips;
  const pushRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!hasNativeMediaSession()) return;
    const el = mediaRef.current;
    if (!el || !file) return;
    const sync = createNativeMediaSync((action) => {
      switch (action.type) {
        case "play":
          void el.play().catch(() => null);
          return;
        case "pause":
        case "stop":
          el.pause();
          return;
        case "seek":
          el.currentTime = action.seconds;
          return;
        case "prev":
          skipsRef.current.onPrev();
          return;
        case "next":
          skipsRef.current.onNext();
          return;
      }
    });
    const push = () => {
      const duration = Number.isFinite(el.duration) ? el.duration : 0;
      sync.push({
        ...nowPlayingMeta(file),
        playing: !el.paused,
        muted: el.muted || el.volume === 0,
        position: el.currentTime || 0,
        duration,
        canPrev: skipsRef.current.canPrev,
        canNext: skipsRef.current.canNext,
      });
    };
    pushRef.current = push;
    for (const name of MEDIA_EVENTS) el.addEventListener(name, push);
    // A new src drops readyState to 0 at once, so this only reports media that belongs to `file`.
    if (el.readyState >= HTMLMediaElement.HAVE_METADATA) push();
    return () => {
      pushRef.current = null;
      for (const name of MEDIA_EVENTS) el.removeEventListener(name, push);
      sync.dispose();
    };
  }, [mediaRef, file]);

  useEffect(() => {
    pushRef.current?.();
  }, [skips.canPrev, skips.canNext]);
}
