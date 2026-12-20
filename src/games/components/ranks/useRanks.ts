import { useMemo } from "react";
import type { MediaFile } from "@/types";
import type { GameRecord } from "../../lib/games";
import { useLibraryTags } from "@/lib/libraryTagsStore";
import { gameVideos } from "../../lib/gamesRoute";
import { useRankStats, type GameItems, type GameRankRow, type RankStats } from "../../lib/ranks/rankStats";
import { gameRanks, globalRanks, type ResolvedRank } from "../../lib/ranks/resolve";

/** Rank stats for the games on this shelf, with each game's videos sent along by library id. */
export function useGamesRankStats(games: readonly Pick<GameRecord, "id">[], files: readonly MediaFile[]): RankStats | null {
  const tagIndex = useLibraryTags((s) => s.videos);
  const gameItems = useMemo(() => {
    const out: GameItems = {};
    for (const g of games) {
      const ids = gameVideos(files, tagIndex, g.id)
        .map((f) => f.sourceId)
        .filter((id): id is string => Boolean(id))
        .sort();
      if (ids.length) out[g.id] = ids;
    }
    return out;
  }, [games, files, tagIndex]);
  return useRankStats(gameItems);
}

export function useGlobalRanks(stats: RankStats | null): ResolvedRank[] {
  return useMemo(() => (stats ? globalRanks(stats) : []), [stats]);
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
