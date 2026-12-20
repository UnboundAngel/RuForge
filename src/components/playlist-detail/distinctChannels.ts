import type { MediaFile } from "@/types";

/** Up to three distinct channels in the playlist's videos, in order of appearance. */
export function distinctChannels(items: readonly MediaFile[], max = 3): { channelId: string; channel: string }[] {
  const out: { channelId: string; channel: string }[] = [];
  for (const f of items) {
    const id = f.youtube?.channelId;
    const name = f.youtube?.channel;
    if (id && name && !out.some((c) => c.channelId === id)) out.push({ channelId: id, channel: name });
    if (out.length >= max) break;
  }
  return out;
}
