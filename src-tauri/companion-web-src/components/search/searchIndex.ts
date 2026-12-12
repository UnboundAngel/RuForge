import { albumGroups, artistGroups, byRecent, isAudio, isVideo, type Group } from "../../library";
import type { CompanionItem } from "../../types";

export type Scope = "all" | "songs" | "videos" | "artists" | "albums";

/** Lowercased fields are cut once per library change, so a keystroke is one `indexOf` per field and nothing is rebuilt per row. */
type Keyed<T> = { v: T; k: string[] };
type Scored<T> = { v: T; s: number };

export type SearchIndex = {
  songs: Keyed<CompanionItem>[];
  videos: Keyed<CompanionItem>[];
  artists: Keyed<Group>[];
  albums: Keyed<Group>[];
};

export type Top = { group: Group; item?: undefined } | { item: CompanionItem; group?: undefined };

export type Hits = {
  songs: CompanionItem[];
  videos: CompanionItem[];
  artists: Group[];
  albums: Group[];
  top: Top | null;
};

const lower = (...fields: Array<string | null | undefined>) => fields.map((f) => (f ?? "").toLowerCase());

export function buildIndex(items: CompanionItem[], playsHere: (item: CompanionItem) => boolean): SearchIndex {
  const audio = byRecent(items.filter(isAudio));
  const playable = audio.filter(playsHere);
  return {
    songs: audio.map((v) => ({ v, k: lower(v.title, v.artist, v.album) })),
    videos: byRecent(items.filter(isVideo)).map((v) => ({ v, k: lower(v.title, v.artist) })),
    artists: artistGroups(playable).map((v) => ({ v, k: lower(v.title) })),
    albums: albumGroups(playable).map((v) => ({ v, k: lower(v.title, v.subtitle) })),
  };
}

/** Exact beats prefix beats word start beats anywhere; an earlier field (title) beats a later one. */
function scoreOf(keys: string[], q: string): number {
  let best = 0;
  keys.forEach((s, i) => {
    const at = s.indexOf(q);
    if (at < 0) return;
    const tier = s === q ? 4 : at === 0 ? 3 : s[at - 1] === " " ? 2 : 1;
    best = Math.max(best, tier * 10 - i);
  });
  return best;
}

function rank<T>(list: Keyed<T>[], q: string): Scored<T>[] {
  const out: Scored<T>[] = [];
  for (const { v, k } of list) {
    const s = scoreOf(k, q);
    if (s > 0) out.push({ v, s });
  }
  return out.sort((a, b) => b.s - a.s);
}

export function search(ix: SearchIndex, q: string): Hits {
  const artists = rank(ix.artists, q);
  const albums = rank(ix.albums, q);
  const songs = rank(ix.songs, q);
  const videos = rank(ix.videos, q);
  const pool: Array<{ s: number; top: Top }> = [];
  if (artists[0]) pool.push({ s: artists[0].s, top: { group: artists[0].v } });
  if (albums[0]) pool.push({ s: albums[0].s, top: { group: albums[0].v } });
  if (songs[0]) pool.push({ s: songs[0].s, top: { item: songs[0].v } });
  if (videos[0]) pool.push({ s: videos[0].s, top: { item: videos[0].v } });
  // Ties keep the order above, so an artist named like a song wins the top slot.
  const top = pool.reduce<{ s: number; top: Top } | null>((best, c) => (!best || c.s > best.s ? c : best), null);
  return {
    artists: artists.map((r) => r.v),
    albums: albums.map((r) => r.v),
    songs: songs.map((r) => r.v),
    videos: videos.map((r) => r.v),
    // Browsing with nothing typed has no best match to feature.
    top: q ? (top?.top ?? null) : null,
  };
}

/** Recently played ids resolved against the library through one map, newest first. */
export function playedItems(items: CompanionItem[], ids: string[], playsHere: (item: CompanionItem) => boolean): CompanionItem[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  return ids.map((id) => byId.get(id)).filter((i): i is CompanionItem => !!i && playsHere(i));
}
