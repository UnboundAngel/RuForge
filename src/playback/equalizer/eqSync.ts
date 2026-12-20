import { useEffect } from "react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { SETTINGS_LS_KEY } from "@/store/settingsFileSync";
import { loadMergedSettings } from "@/store/types";
import { applyEqualizerProfile } from "./eqChain";
import { followEqualizerDrafts } from "./eqDraftChannel";
import { normalizeEqualizer } from "./eqPresets";
import { eqProfileFor, type EqProfileId, type EqualizerProfiles } from "./eqProfiles";

let started = false;
let profiles: EqualizerProfiles | null = null;
/** Set by a pop-out player, whose window store never sees what it plays. */
let pinned: EqProfileId | null = null;
let storeProfile: EqProfileId = "videos";

function apply(): void {
  if (!profiles) return;
  const profile = pinned ?? storeProfile;
  applyEqualizerProfile(profile, normalizeEqualizer(profiles[profile]));
}

/**
 * Feeds every live chain from the settings, picking the mode's equalizer for what plays. The main
 * window follows the store; pop-out windows never see store changes from other windows, so they
 * follow the shared localStorage copy (the same route the mini player already uses for its other
 * settings) and pin their own mode.
 */
export function startEqualizerSync(): void {
  if (started) return;
  started = true;
  const s = useRuforgeStore.getState();
  let lastFile = s.playingFile;
  let lastMode = s.navMode;
  profiles = s.settings.equalizerProfiles;
  storeProfile = eqProfileFor(lastFile?.path, lastMode);
  apply();
  useRuforgeStore.subscribe((next) => {
    const nextProfiles = next.settings.equalizerProfiles;
    if (nextProfiles === profiles && next.playingFile === lastFile && next.navMode === lastMode) return;
    lastFile = next.playingFile;
    lastMode = next.navMode;
    profiles = nextProfiles;
    storeProfile = eqProfileFor(lastFile?.path, lastMode);
    apply();
  });
  window.addEventListener("storage", (e) => {
    if (e.key !== SETTINGS_LS_KEY) return;
    profiles = loadMergedSettings().equalizerProfiles;
    apply();
  });
  followEqualizerDrafts();
}

/** A pop-out player plays the equalizer of the mode its file belongs to; null hands back to the store. */
export function usePinnedEqualizerProfile(profile: EqProfileId | null): void {
  useEffect(() => {
    startEqualizerSync();
    pinned = profile;
    apply();
    return () => {
      pinned = null;
      apply();
    };
  }, [profile]);
}
