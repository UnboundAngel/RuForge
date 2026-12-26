import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

export type GameRankRow = {
  gameId: string;
  playSec: number;
  sessions: number;
  daysPlayed: number;
  firstPlayed: number | null;
  lastPlayed: number | null;
  watchSec: number;
  videosWatched: number;
};

export type RankStats = {
  games: GameRankRow[];
  gamesPlayed: number;
  playSec: number;
  watchSec: number;
  videosWatched: number;
  firstSeen: number | null;
  /** Steam's own playtime raised at least one game's time. */
  steamPlay: boolean;
};

export type RankQuery = {
  /** Library item ids per game, so the backend can count which game videos were watched. */
  gameItems: Record<string, string[]>;
  /** Steam app id per game, so Steam's own playtime counts. */
  steamApps: Record<string, number>;
};

const cache = new Map<string, RankStats>();

function fetchRankStats(query: RankQuery): Promise<RankStats> {
  return invoke("games_rank_stats", { query });
}

/** Rank stats for the current library. Shows the last answer for the same query while refetching. */
export function useRankStats(query: RankQuery): RankStats | null {
  const key = JSON.stringify(query);
  const [stats, setStats] = useState<RankStats | null>(() => cache.get(key) ?? null);
  useEffect(() => {
    let live = true;
    setStats((prev) => cache.get(key) ?? prev);
    fetchRankStats(JSON.parse(key) as RankQuery)
      .then((next) => {
        cache.set(key, next);
        if (live) setStats(next);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [key]);
  return stats;
}
