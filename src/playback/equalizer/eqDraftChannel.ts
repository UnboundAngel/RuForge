/**
 * Curve drags apply live in the window doing the dragging, but other windows only see settings on
 * commit, so a pop-out player heard the drag only on release. Drafts go out on a channel instead;
 * the commit still travels through settings.
 */

import { applyEqualizer, setEqualizerCompare } from "./eqChain";
import { normalizeEqualizer, type EqualizerSettings } from "./eqPresets";

const CHANNEL_NAME = "ruforge-equalizer-draft";
/** One instance per window: a BroadcastChannel never receives its own messages, so this window ignores its drafts. */
let channel: BroadcastChannel | null = null;

function draftChannel(): BroadcastChannel | null {
  if (!channel && typeof BroadcastChannel !== "undefined") channel = new BroadcastChannel(CHANNEL_NAME);
  return channel;
}

/** Plays `settings` here and in every other window without saving them. */
export function draftEqualizer(settings: EqualizerSettings): void {
  applyEqualizer(settings);
  draftChannel()?.postMessage(settings);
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
    else applyEqualizer(normalizeEqualizer(e.data));
  });
}
