import { localImageSrc } from "@/lib/localImageSrc";
import { bestCoverPath } from "@/mediaKind";
import type { MediaFile } from "@/types";
import { MUSIC_MINI_VOLUME_KEY } from "../musicMiniConstants";

export type TrackDirection = "next" | "prev" | null;

export interface CoverLayer {
  id: number;
  file: MediaFile;
  coverSrc: string | null;
  dir: TrackDirection;
}

export type MiniAdvanceTarget = {
  playingFromManualQueue: boolean;
  manualQueue: string[];
  manualQueueContextIndex: number | null;
  playlistIndex: number;
};

export type MiniLoadFile = (
  file: MediaFile,
  startTime: number,
  shouldPause: boolean,
  playbackSpeed: number,
  dir: TrackDirection,
  advance?: MiniAdvanceTarget,
) => void;

export function readStoredVolume(): number {
  try {
    const raw = localStorage.getItem(MUSIC_MINI_VOLUME_KEY);
    const n = raw ? parseFloat(raw) : NaN;
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 1;
  } catch {
    return 1;
  }
}

export function writeStoredVolume(v: number) {
  try {
    localStorage.setItem(MUSIC_MINI_VOLUME_KEY, String(Math.max(0, Math.min(1, v))));
  } catch {
    /* quota */
  }
}

export function coverSrcFor(file: MediaFile): string | null {
  const p = bestCoverPath(file);
  return p ? localImageSrc(p) : null;
}

export function beginAtTime(
  el: HTMLAudioElement,
  startTime: number,
  shouldPause: boolean,
  onReady: (paused: boolean) => void,
) {
  const dur = el.duration;
  const t = Number.isFinite(startTime) ? Math.max(0, startTime) : 0;
  const target = isFinite(dur) && dur > 0 ? Math.min(t, dur) : t;

  const startPlayback = () => {
    if (shouldPause) {
      el.pause();
      onReady(true);
    } else {
      void el
        .play()
        .then(() => onReady(false))
        .catch(() => onReady(true));
    }
  };

  if (target <= 0.05) {
    el.currentTime = 0;
    startPlayback();
    return;
  }

  const onSeeked = () => {
    el.removeEventListener("seeked", onSeeked);
    startPlayback();
  };
  el.addEventListener("seeked", onSeeked);
  el.currentTime = target;
  if (Math.abs(el.currentTime - target) < 0.05) {
    el.removeEventListener("seeked", onSeeked);
    startPlayback();
  }
}
