import type { VirtualPlaylistRecord } from "@/virtualPlaylists";
import { pathKey as filePathKey } from "@/lib/pathKey";

function pathKey(path: string): string {
  return filePathKey(path);
}

/** A game's own video playlist. If the user made several, the newest edit wins. */
export function findGamePlaylist(
  records: readonly VirtualPlaylistRecord[],
  gameId: string,
): VirtualPlaylistRecord | null {
  let best: VirtualPlaylistRecord | null = null;
  for (const r of records) {
    if (r.kind === "music" || r.gameId !== gameId) continue;
    if (!best || r.updatedAt > best.updatedAt) best = r;
  }
  return best;
}

/**
 * Tagged videos the playlist does not hold yet, in the order the game page lists them.
 * The same file reached by two spellings of its path shows once.
 */
export function suggestedGamePlaylistAdds<T extends { path: string }>(
  videos: readonly T[],
  playlist: Pick<VirtualPlaylistRecord, "items"> | null,
): T[] {
  const taken = new Set<string>();
  for (const item of playlist?.items ?? []) taken.add(pathKey(item.path));
  const out: T[] = [];
  for (const video of videos) {
    const key = pathKey(video.path);
    if (taken.has(key)) continue;
    taken.add(key);
    out.push(video);
  }
  return out;
}

export type RecommendedGamePlaylistGroup<
  G extends { id: string; name: string },
  T extends { path: string; created: number },
> = {
  game: G;
  videos: readonly T[];
};

export type RecommendedGamePlaylist<
  G extends { id: string; name: string },
  T extends { path: string; created: number },
> = {
  game: G;
  playlist: VirtualPlaylistRecord | null;
  /** Tagged downloads for the game. */
  tagged: T[];
  /** Still missing from the game playlist (every tagged video when none exists). */
  missing: T[];
  newest: T;
};

/**
 * Games that should surface under Video Library > Playlists > Recommended:
 * tagged downloads exist, and either there is no game playlist yet or it is missing some.
 * Newest tagged video first.
 */
export function recommendedGamePlaylists<
  G extends { id: string; name: string },
  T extends { path: string; created: number },
>(
  groups: readonly RecommendedGamePlaylistGroup<G, T>[],
  records: readonly VirtualPlaylistRecord[],
): RecommendedGamePlaylist<G, T>[] {
  const out: RecommendedGamePlaylist<G, T>[] = [];
  for (const { game, videos } of groups) {
    if (videos.length === 0) continue;
    const playlist = findGamePlaylist(records, game.id);
    const missing = suggestedGamePlaylistAdds(videos, playlist);
    if (playlist && missing.length === 0) continue;
    let newest = videos[0]!;
    for (let i = 1; i < videos.length; i++) {
      const v = videos[i]!;
      if (v.created > newest.created) newest = v;
    }
    out.push({ game, playlist, tagged: [...videos], missing, newest });
  }
  out.sort((a, b) => b.newest.created - a.newest.created);
  return out;
}
