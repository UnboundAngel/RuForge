/**
 * Curve drags apply live in the window doing the dragging, but other windows only see settings on
 * commit, so a pop-out player heard the drag only on release. Drafts go out on a channel instead;
 * the commit still travels through settings.
 */

import { applyEqualizer, playingEqualizerProfile, setEqualizerCompare } from "./eqChain";
import { normalizeEqualizer, type EqualizerSettings } from "./eqPresets";
import type { EqProfileId } from "./eqProfiles";

const CHANNEL_NAME = "ruforge-equalizer-draft";
/** One instance per window: a BroadcastChannel never receives its own messages, so this window ignores its drafts. */
let channel: BroadcastChannel | null = null;

function draftChannel(): BroadcastChannel | null {
  if (!channel && typeof BroadcastChannel !== "undefined") channel = new BroadcastChannel(CHANNEL_NAME);
  return channel;
}

type DraftMessage = { profile: EqProfileId; settings: EqualizerSettings };

function isDraftMessage(data: unknown): data is DraftMessage {
  if (typeof data !== "object" || data === null) return false;
  const profile = (data as DraftMessage).profile;
  return profile === "videos" || profile === "music";
}

/** Plays `settings` here and in every other window that plays `profile`, without saving them. */
export function draftEqualizer(profile: EqProfileId, settings: EqualizerSettings): void {
  if (profile === playingEqualizerProfile()) applyEqualizer(settings);
  draftChannel()?.postMessage({ profile, settings } satisfies DraftMessage);
}

type CompareMessage = { compare: boolean };

function isCompareMessage(data: unknown): data is CompareMessage {
  return typeof data === "object" && data !== null && typeof (data as CompareMessage).compare === "boolean";
}

/** Hold to compare, here and in a pop-out player that may be the one making the sound. */
export function compareEqualizer(on: boolean): void {
  setEqualizerCompare(on);
  draftChannel()?.postMessage({ compare: on } satisfies CompareMessage);
}

export function followEqualizerDrafts(): void {
  draftChannel()?.addEventListener("message", (e: MessageEvent<unknown>) => {
    if (isCompareMessage(e.data)) setEqualizerCompare(e.data.compare);
    else if (isDraftMessage(e.data) && e.data.profile === playingEqualizerProfile()) {
      applyEqualizer(normalizeEqualizer(e.data.settings));
    }
  });
}
