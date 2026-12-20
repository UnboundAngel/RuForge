import type { ActiveTab, BrowseTab } from "@/store/types";
import { gameIdOfTag, gameTagId, videoKey, type VideoTagRef } from "@/lib/libraryTags";

type TaggableVideo = { path: string; sourceId?: string | null; sourceUrl?: string | null; created: number };
type VideoTagIndex = Readonly<Record<string, readonly VideoTagRef[]>>;

export type GameTab = "overview" | "videos" | "guides" | "search";

export const GAME_TABS: readonly { id: GameTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "videos", label: "Videos" },
  { id: "guides", label: "Guides" },
  { id: "search", label: "Search" },
];

export type TagDestination =
  | { view: "games"; gameId: string; tab: GameTab }
  | { view: "media"; tagId: string };

/** Game tags live on the game page; plain tags keep their library tag page. */
export function tagDestination(tagId: string): TagDestination {
  const gameId = gameIdOfTag(tagId);
  return gameId ? { view: "games", gameId, tab: "videos" } : { view: "media", tagId };
}

export function isBrowseTab(tab: ActiveTab): tab is BrowseTab {
  return tab === "media" || tab === "games";
}

/** Where closing the player lands: the view the video was opened from. */
export function playerReturnTab(browseTab: BrowseTab | undefined): BrowseTab {
  return browseTab === "games" ? "games" : "media";
}

/** A game page's videos, newest download first. */
export function gameVideos<T extends TaggableVideo>(files: readonly T[], videos: VideoTagIndex, gameId: string): T[] {
  const tagId = gameTagId(gameId);
  return files
    .filter((f) => videos[videoKey(f)]?.some((r) => r.tagId === tagId))
    .sort((a, b) => b.created - a.created);
}

/** Tagged video count per game id. A video with two game tags counts once for each. */
export function gameVideoCounts(files: readonly TaggableVideo[], videos: VideoTagIndex): Map<string, number> {
  const out = new Map<string, number>();
  for (const f of files) {
    const refs = videos[videoKey(f)];
    if (!refs) continue;
    const seen = new Set<string>();
    for (const r of refs) {
      const gameId = gameIdOfTag(r.tagId);
      if (!gameId || seen.has(gameId)) continue;
      seen.add(gameId);
      out.set(gameId, (out.get(gameId) ?? 0) + 1);
    }
  }
  return out;
}

/** Newest videos tagged with any of `gameIds`, for the Games home shelf. */
export function latestGameVideos<T extends TaggableVideo>(
  files: readonly T[],
  videos: VideoTagIndex,
  gameIds: readonly string[],
  limit: number,
): T[] {
  const tagIds = new Set(gameIds.map(gameTagId));
  return files
    .filter((f) => videos[videoKey(f)]?.some((r) => tagIds.has(r.tagId)))
    .sort((a, b) => b.created - a.created)
    .slice(0, Math.max(0, limit));
}

/** Games with videos come first, most recent video first; the rest keep library order. */
export function gamesByRecentVideo<G extends { id: string }>(
  games: readonly G[],
  files: readonly TaggableVideo[],
  videos: VideoTagIndex,
): G[] {
  const newest = new Map<string, number>();
  for (const f of files) {
    for (const r of videos[videoKey(f)] ?? []) {
      const gameId = gameIdOfTag(r.tagId);
      if (gameId && f.created > (newest.get(gameId) ?? -Infinity)) newest.set(gameId, f.created);
    }
  }
  return games
    .map((g, i) => ({ g, i, at: newest.get(g.id) }))
    .sort((a, b) => {
      if (a.at != null && b.at != null) return b.at - a.at;
      if (a.at != null) return -1;
      if (b.at != null) return 1;
      return a.i - b.i;
    })
    .map((x) => x.g);
}

export function videoCountLabel(n: number): string {
  return n === 0 ? "No videos yet" : `${n} video${n === 1 ? "" : "s"}`;
}
