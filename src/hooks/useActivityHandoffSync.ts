import { useEffect, type RefObject } from "react";

import type { ActivityHandoffSyncPayload } from "@/lib/activityTypes";
import { postPrivateState } from "@/lib/privateMailbox";
import type { MediaFile } from "@/types";

const MEDIA_EVENTS = ["loadedmetadata", "play", "pause", "seeked"] as const;
/** A track change fires metadata, seek and play within a few ms; one message is enough. */
const COALESCE_MS = 150;

/**
 * Keeps main's copy of a mini player's playback current, so Discord, the island and
 * the activity card follow pause, play and seeks made in the mini window.
 */
export function useActivityHandoffSync(
  surface: ActivityHandoffSyncPayload["surface"],
  mediaRef: RefObject<HTMLMediaElement | null>,
  file: MediaFile | null,
): void {
  useEffect(() => {
    const el = mediaRef.current;
    if (!el || !file) return;
    let timer: number | null = null;
    const send = () => {
      timer = null;
      const payload: ActivityHandoffSyncPayload = {
        surface,
        path: file.path,
        startTime: Math.max(0, el.currentTime || 0),
        paused: el.paused,
      };
      void postPrivateState("activity-handoff", "main", "activity-handoff-sync", payload).catch(
        () => null,
      );
    };
    const schedule = () => {
      if (timer != null) window.clearTimeout(timer);
      timer = window.setTimeout(send, COALESCE_MS);
    };
    for (const name of MEDIA_EVENTS) el.addEventListener(name, schedule);
    // Setting a new src drops readyState to 0 at once, so this only fires for media
    // that already belongs to `file`.
    if (el.readyState >= HTMLMediaElement.HAVE_METADATA) schedule();
    return () => {
      if (timer != null) window.clearTimeout(timer);
      for (const name of MEDIA_EVENTS) el.removeEventListener(name, schedule);
    };
  }, [surface, mediaRef, file]);
}
