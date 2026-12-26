import { useMemo } from "react";
import type { MediaFile } from "@/types";
import type { GameRecord } from "../../lib/games";
import { gameIdOfTag } from "@/lib/libraryTags";
import { useLibraryTags } from "@/lib/libraryTagsStore";
import { gameVideos } from "../../lib/gamesRoute";
import { useRankStats, type GameRankRow, type RankQuery, type RankStats } from "../../lib/ranks/rankStats";
import { gameRanks, globalRanks, type ResolvedRank } from "../../lib/ranks/resolve";

/** Rank stats for the games on this shelf, with each game's videos sent along by library id. */
export function useGamesRankStats(
  games: readonly Pick<GameRecord, "id" | "steamAppId">[],
  files: readonly MediaFile[],
): RankStats | null {
  const tagIndex = useLibraryTags((s) => s.videos);
  const query = useMemo((): RankQuery => {
    const sets = new Map(games.map((g) => [g.id, new Set<string>()]));
    for (const g of games) {
      for (const f of gameVideos(files, tagIndex, g.id)) if (f.sourceId) sets.get(g.id)?.add(f.sourceId);
    }
    // Tags outlive deleted files, so a video watched and then deleted still counts for its game.
    for (const [key, refs] of Object.entries(tagIndex)) {
      if (!key.startsWith("yt:")) continue;
      for (const r of refs) sets.get(gameIdOfTag(r.tagId) ?? "")?.add(key.slice(3));
    }
    const gameItems: RankQuery["gameItems"] = {};
    for (const [id, ids] of sets) if (ids.size) gameItems[id] = [...ids].sort();
    return { gameItems, steamApps: steamAppsOf(games) };
  }, [games, files, tagIndex]);
  return useRankStats(query);
}

function steamAppsOf(games: readonly Pick<GameRecord, "id" | "steamAppId">[]): RankQuery["steamApps"] {
  const out: RankQuery["steamApps"] = {};
  for (const g of games) if (g.steamAppId) out[g.id] = g.steamAppId;
  return out;
}

export function useGlobalRanks(stats: RankStats | null, shelfSize: number): ResolvedRank[] {
  return useMemo(() => (stats ? globalRanks(stats, shelfSize) : []), [stats, shelfSize]);
}

/** This game's stats row and its ranks; the row is null until the game has been played. */
export function useGameRanks(
  stats: RankStats | null,
  gameId: string | null,
): { row: GameRankRow | null; ranks: ResolvedRank[]; loaded: boolean } {
  return useMemo(() => {
    if (!stats || !gameId) return { row: null, ranks: [], loaded: false };
    const row = stats.games.find((g) => g.gameId === gameId) ?? null;
    return { row, ranks: gameRanks(row), loaded: true };
  }, [stats, gameId]);
}
