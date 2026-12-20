import type { RefObject } from "react";
import { usePinnedEqualizerProfile } from "./equalizer/eqSync";
import { eqProfileFor } from "./equalizer/eqProfiles";
import { useVolumeLeveler } from "./loudness/volumeLeveler";

/**
 * The sound path of a pop-out player: volume leveling, plus the equalizer of the mode its file
 * belongs to, since the pop-out's window store never learns what it plays.
 */
export function usePopOutSound(ref: RefObject<HTMLMediaElement | null>, file: { path: string } | null): void {
  useVolumeLeveler(ref);
  usePinnedEqualizerProfile(file ? eqProfileFor(file.path, "default") : null);
}
