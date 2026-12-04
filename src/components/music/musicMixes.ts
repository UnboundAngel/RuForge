import type { MediaFile } from "@/types";
import type { ListenStat } from "./musicListenStats";
import type { LikedTrackRecord } from "./musicLikedTracks";

const DAY_MS = 24 * 60 * 60 * 1000;
export const ON_REPEAT_WINDOW_MS = 30 * DAY_MS;
export const FORGOTTEN_AFTER_MS = 90 * DAY_MS;
const ON_REPEAT_MIN_PLAYS = 3;
const MIX_CAP = 50;
/** Fewer songs than this reads as a fluke, not a mix. */
export const MIX_MIN_SONGS = 5;

type Lookup = (identityKey: string, path: string) => MediaFile | undefined;

export function buildMixLookup(files: MediaFile[], keyOf: (f: MediaFile) => string): Lookup {
  const byKey = new Map<string, MediaFile>();
  const byPath = new Map<string, MediaFile>();
  for (const f of files) {
    byKey.set(keyOf(f), f);
    byPath.set(f.path, f);
  }
  return (key, path) => byKey.get(key) ?? byPath.get(path);
}

/** Songs played the most over the last 30 days, at least three plays each. */
export function onRepeatMix(stats: ListenStat[], lookup: Lookup, now = Date.now()): MediaFile[] {
  const out: MediaFile[] = [];
  const recent = stats
    .filter((s) => now - s.lastPlayed <= ON_REPEAT_WINDOW_MS && s.playCount >= ON_REPEAT_MIN_PLAYS)
    .sort((a, b) => b.playCount - a.playCount || b.lastPlayed - a.lastPlayed);
  for (const s of recent) {
    const file = lookup(s.identityKey, s.path);
    if (file && !out.includes(file)) out.push(file);
    if (out.length >= MIX_CAP) break;
  }
  return out;
}

/** Liked songs nobody has played for 90 days; a song never played counts from when it was liked. */
export function forgottenFavoritesMix(
  liked: LikedTrackRecord[],
  stats: ListenStat[],
  lookup: Lookup,
  now = Date.now(),
): MediaFile[] {
  const lastPlayed = new Map(stats.map((s) => [s.identityKey, s.lastPlayed]));
  const stale = liked
    .map((r) => ({ r, last: lastPlayed.get(r.identityKey) ?? r.likedAt }))
    .filter((x) => now - x.last >= FORGOTTEN_AFTER_MS)
    .sort((a, b) => a.last - b.last);
  const out: MediaFile[] = [];
  for (const { r } of stale) {
    const file = lookup(r.identityKey, r.path);
    if (file && !out.includes(file)) out.push(file);
    if (out.length >= MIX_CAP) break;
  }
  return out;
}

/** "Artist A, Artist B and more", the way Spotify credits a mix. */
export function mixArtistLine(files: MediaFile[], artistOf: (f: MediaFile) => string): string {
  const names: string[] = [];
  for (const f of files) {
    const a = artistOf(f).trim();
    if (a && !names.includes(a)) names.push(a);
    if (names.length > 3) break;
  }
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, 2).join(", ")} and more`;
}
