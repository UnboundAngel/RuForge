import { displaySongTitle } from "../../../../src/components/music/musicTitleDisplay";
import type { CompanionItem } from "../../types";

export type TrackLabel = { title: string; credit: string | null };

// YouTube channels append these to the artist: "Lil Baby Official" credits "Lil Baby".
const CHANNEL_NOISE = /\b(official|vevo|topic)\b/gi;

function squash(name: string): string {
  return name.toLowerCase().replace(CHANNEL_NOISE, "").replace(/[^\p{L}\p{N}]+/gu, "");
}

/** "NF" names the channel "NFrealmusic"; "Lil Baby & Lil Durk" starts with "Lil Baby". */
function sameArtist(name: string, own: string): boolean {
  const s = squash(name);
  return s.length >= 2 && (s.startsWith(own) || own.startsWith(s));
}

/**
 * Row title without the artist the page already shows, plus a credit only when it adds a
 * name. `owner` is the album or artist the page is about; null lists show every artist.
 */
export function trackLabel(item: CompanionItem, owner: string | null): TrackLabel {
  const name = owner ?? item.artist ?? "";
  const own = squash(name);
  const split = /^(.+?)\s+[-–]\s+(.+)$/.exec(item.title.trim());
  if (split && own && sameArtist(split[1]!, own)) {
    const extra = squash(split[1]!).length > own.length;
    return { title: displaySongTitle(split[2]!, null), credit: extra ? split[1]! : owner === null ? item.artist || null : null };
  }
  const credit = owner === null || squash(item.artist ?? "") !== own ? item.artist || null : null;
  return { title: displaySongTitle(item.title, name), credit };
}
