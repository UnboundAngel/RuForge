import type { TopRow } from "@/lib/activityStats";
import type { RecapBundle } from "./types";

function stat<T>(value: T, sampleSize = 1) {
  return { value, liveOnly: false, sampleSize };
}

function row(key: string, label: string, count: number): TopRow {
  return { key, label, count: stat(count) };
}

/** Dev-only sample bundle when local activity stats are empty. */
export function recapFixture(year: number): RecapBundle {
  const cells = Array.from({ length: 7 }, (_, d) =>
    Array.from({ length: 24 }, (_, h) => stat(h >= 22 || h < 2 ? 600 + d * 40 : h === 12 ? 200 : 0)),
  );
  return {
    year,
    firstSong: { key: "fixture-first", label: "First Light", ts: new Date(year, 0, 2, 8, 15).getTime() },
    listenSec: 3600 * 410,
    watchSec: 3600 * 220,
    gameSec: 3600 * 96,
    downloads: 842,
    downloadBytes: 120e9,
    sponsorSec: 3600 * 3,
    topArtist: row("a1", "Studio Echo", 140),
    topTracks: [
      row("t1", "Midnight Drive", 88),
      row("t2", "Paper Lanterns", 71),
      row("t3", "Northbound", 64),
      row("t4", "Glass Harbor", 52),
      row("t5", "Slow Signal", 47),
    ],
    topChannel: row("c1", "Example Channel", 120),
    topGame: row("g1", "Example Game", 34),
    longestGameSec: 3600 * 6.2,
    bestStreak: 21,
    activeDays: 244,
    calendar: Array.from({ length: 365 }, (_, i) => {
      const d = new Date(year, 0, 1 + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      return {
        date: key,
        downloads: stat(i % 3 === 0 ? 4 : 0),
        watchSec: stat(i % 5 === 0 ? 3600 : 0),
        listenSec: stat(i % 2 === 0 ? 1800 : 0),
        activeMinutes: stat(i % 3 === 1 ? 0 : 30),
      };
    }),
    clock: { cells },
    binge: {
      seconds: 3600 * 7.5,
      startedAt: new Date(year, 6, 4, 20, 0).getTime(),
      endedAt: new Date(year, 6, 5, 3, 30).getTime(),
      titles: ["Show A", "Show B"],
    },
    biggestDay: { date: `${year}-03-14`, downloads: 22 },
    personality: {
      label: "The Night Owl",
      blurb: "68% of your play time was between 10 PM and 6 AM.",
      rule: "fixture",
    },
    since: { watching: 9, games: 9 },
  };
}
