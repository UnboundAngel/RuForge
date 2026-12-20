import { useMemo } from "react";
import { EMPTY_VIDEO_QUEUE } from "@/lib/videoQueue/logic";
import { nextVideo, previousVideo, useVideoQueueStore } from "@/lib/videoQueue";
import type { MediaFile } from "@/types";

/** The list playback follows right now; `audio` files skip the video queue, which never holds them. */
export type VideoSequence = { order: readonly MediaFile[]; audio: boolean; play: (file: MediaFile) => void };

/** The same neighbors Shift+N / Shift+P pick: queued videos first, then the playlist or Next up order. */
export function useVideoSteps(file: MediaFile, seq: VideoSequence): { prev: (() => void) | null; next: (() => void) | null } {
  const queue = useVideoQueueStore();
  const { order, audio, play } = seq;
  return useMemo(() => {
    const state = audio ? EMPTY_VIDEO_QUEUE : queue;
    const prev = previousVideo(file, order, state);
    const next = nextVideo(file, order, state);
    return {
      prev: prev ? () => play(prev) : null,
      next: next ? () => play(next) : null,
    };
  }, [file, order, audio, play, queue]);
}
