import { releaseAnalyserGraph } from "@/audioAnalyserGraph";
import type { MediaFile } from "@/types";
import type { MusicAdvanceNextResult } from "./musicAdvanceQueue";
import {
  MUSIC_CROSSFADE_MIN_SOLO_SEC,
  MUSIC_CROSSFADE_PRELOAD_LEAD_SEC,
} from "./musicCrossfadeStorage";

export type CrossfadePhase = "idle" | "preloading" | "overlapping";

export type CrossfadeAbortReason =
  | "user-skip"
  | "user-seek"
  | "stop"
  | "handoff"
  | "loop-one"
  | "crossfade-off"
  | "preload-cancel";

export const OVERLAP_ABORTABLE: ReadonlySet<CrossfadeAbortReason> = new Set([
  "user-skip",
  "user-seek",
  "stop",
  "handoff",
  "loop-one",
  "crossfade-off",
]);

export type PendingCrossfade = {
  generation: number;
  file: MediaFile;
  fadeSec: number;
  fromResolve: MusicAdvanceNextResult | null;
  fromEndless: {
    folderAudioPlaylistAfter: MediaFile[];
    endlessFromIndex: number;
  } | null;
};

export function equalPowerOutGain(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return Math.cos((x * Math.PI) / 2);
}

export function equalPowerInGain(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return Math.sin((x * Math.PI) / 2);
}

/** min(configured, duration - min solo); 0 skips crossfade. */
export function musicCrossfadeEffectiveSec(
  durationSec: number,
  crossfadeSec: number,
): number {
  if (crossfadeSec <= 0) return 0;
  if (!Number.isFinite(durationSec) || durationSec <= 0) return 0;
  const room = durationSec - MUSIC_CROSSFADE_MIN_SOLO_SEC;
  if (room <= 0) return 0;
  return Math.min(crossfadeSec, room);
}

export function musicCrossfadeEligible(
  durationSec: number,
  crossfadeSec: number,
  loopOne: boolean,
): boolean {
  if (loopOne) return false;
  return musicCrossfadeEffectiveSec(durationSec, crossfadeSec) > 0;
}

/** What crossfade will do at the end of the current song, for the player bar panel. */
export type MusicCrossfadePlan =
  | { kind: "off" | "loop-one" | "too-short" | "unknown" }
  | { kind: "fades"; startAt: number };

export function musicCrossfadePlan(
  durationSec: number,
  crossfadeSec: number,
  loopOne: boolean,
): MusicCrossfadePlan {
  if (crossfadeSec <= 0) return { kind: "off" };
  if (loopOne) return { kind: "loop-one" };
  if (!Number.isFinite(durationSec) || durationSec <= 0) return { kind: "unknown" };
  const fadeSec = musicCrossfadeEffectiveSec(durationSec, crossfadeSec);
  if (fadeSec <= 0) return { kind: "too-short" };
  return { kind: "fades", startAt: durationSec - fadeSec };
}

export function musicCrossfadeArmWindowBlown(
  remainingSec: number,
  fadeSec: number,
): boolean {
  if (fadeSec <= 0) return true;
  if (!Number.isFinite(remainingSec)) return true;
  return remainingSec < MUSIC_CROSSFADE_PRELOAD_LEAD_SEC;
}

/** Stops a crossfade element and empties it so it holds no file. */
export function unloadAudioEl(el: HTMLAudioElement): void {
  el.pause();
  releaseAnalyserGraph(el, true);
  el.removeAttribute("src");
  el.load();
}
