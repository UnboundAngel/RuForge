/** One saved equalizer per mode: Videos and Music each keep their own, with nothing to set up. */

import { isAudioOnlyPath } from "@/mediaKind";
import type { NavMode } from "@/store/types";
import { DEFAULT_EQUALIZER, normalizeEqualizer, type EqualizerSettings } from "./eqPresets";

export type EqProfileId = "videos" | "music";

export type EqualizerProfiles = Record<EqProfileId, EqualizerSettings>;

export const EQ_PROFILE_LABEL: Record<EqProfileId, string> = { videos: "Videos", music: "Music" };

export const EQ_PROFILE_OPTIONS: readonly { value: EqProfileId; label: string }[] = [
  { value: "videos", label: EQ_PROFILE_LABEL.videos },
  { value: "music", label: EQ_PROFILE_LABEL.music },
];

/** Says where an edit lands, in the words the mode switcher uses. */
export const EQ_PROFILE_SCOPE: Record<EqProfileId, string> = {
  videos: "For videos. Music keeps its own.",
  music: "For music. Videos keep their own.",
};

export const DEFAULT_EQUALIZER_PROFILES: EqualizerProfiles = {
  videos: DEFAULT_EQUALIZER,
  music: DEFAULT_EQUALIZER,
};

/**
 * Up to 0.12.0 one `equalizer` covered everything; it seeds whichever mode has no saved
 * equalizer yet, so nobody's sound changes on update.
 */
export function normalizeEqualizerProfiles(raw: unknown, legacy: unknown): EqualizerProfiles {
  const saved = typeof raw === "object" && raw !== null ? (raw as Partial<Record<EqProfileId, unknown>>) : {};
  const seed = normalizeEqualizer(legacy);
  return {
    videos: saved.videos === undefined ? seed : normalizeEqualizer(saved.videos),
    music: saved.music === undefined ? seed : normalizeEqualizer(saved.music),
  };
}

/**
 * A song keeps the Music equalizer while you browse Videos, and a video the Videos one, so the
 * tone never flips mid-track on a mode switch. With nothing playing, the mode you are in decides.
 */
export function eqProfileFor(playingPath: string | null | undefined, navMode: NavMode): EqProfileId {
  if (playingPath) return isAudioOnlyPath(playingPath) ? "music" : "videos";
  return navMode === "music" ? "music" : "videos";
}
