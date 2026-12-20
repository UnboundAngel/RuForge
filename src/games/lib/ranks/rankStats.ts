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
};

/** Library item ids per game, so the backend can count which game videos were watched. */
export type GameItems = Record<string, string[]>;

const cache = new Map<string, RankStats>();

export function fetchRankStats(gameItems: GameItems): Promise<RankStats> {
  return invoke("games_rank_stats", { query: { gameItems } });
}

/** Rank stats for the current library. Shows the last answer for the same query while refetching. */
export function useRankStats(gameItems: GameItems): RankStats | null {
  const key = JSON.stringify(gameItems);
  const [stats, setStats] = useState<RankStats | null>(() => cache.get(key) ?? null);
  useEffect(() => {
    let live = true;
    setStats((prev) => cache.get(key) ?? prev);
    fetchRankStats(JSON.parse(key) as GameItems)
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
