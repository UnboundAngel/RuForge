import {
  statsCalendar,
  statsClock,
  statsSummary,
  statsTop,
  type CalendarDay,
  type ClockMatrix,
  type LongestBinge,
  type TopRow,
} from "@/lib/activityStats";
import { invokeScheduled } from "@/lib/scheduled/status";
import { derivePersonality } from "./personality";
import type { FirstSong, RecapBundle, SlideId } from "./types";
import { calendarYearRange } from "./yearRange";

type YearFacts = {
  firstSong: FirstSong | null;
  longestGameSec: number;
  firstGameDate: string | null;
  binge: LongestBinge | null;
};

function played(rows: TopRow[]): TopRow[] {
  return rows.filter((row) => row.count.value > 0);
}

/** Ties on plays go to the one listened to longer. */
function ranked(rows: TopRow[]): TopRow[] {
  const seconds = (row: TopRow) => row.seconds?.value ?? 0;
  return played(rows)
    .sort((a, b) => b.count.value - a.count.value || seconds(b) - seconds(a));
}

function isActive(day: CalendarDay): boolean {
  return day.downloads.value + day.watchSec.value + day.listenSec.value + day.activeMinutes.value > 0;
}

function biggestDayInYear(calendar: CalendarDay[]) {
  let best: { date: string; downloads: number } | null = null;
  for (const day of calendar) {
    const n = day.downloads.value;
    if (n <= 0) continue;
    if (!best || n > best.downloads) best = { date: day.date, downloads: n };
  }
  return best;
}

/** Calendar days arrive sorted by date. */
function bestStreakIn(days: CalendarDay[]): number {
  let best = 0;
  let run = 0;
  let prev = 0;
  for (const day of days) {
    const at = Date.parse(day.date) / 86_400_000;
    run = at - prev === 1 ? run + 1 : 1;
    prev = at;
    best = Math.max(best, run);
  }
  return best;
}

function mergeClocks(a: ClockMatrix, b: ClockMatrix): ClockMatrix {
  return {
    cells: a.cells.map((day, d) =>
      day.map((cell, h) => ({
        ...cell,
        value: cell.value + b.cells[d][h].value,
        sampleSize: cell.sampleSize + b.cells[d][h].sampleSize,
      })),
    ),
  };
}

function sinceMonths(calendar: CalendarDay[], firstGameDate: string | null): RecapBundle["since"] {
  const listen = calendar.find((d) => d.listenSec.value > 0)?.date;
  const watch = calendar.find((d) => d.watchSec.value > 0)?.date;
  const download = calendar.find((d) => d.downloads.value > 0)?.date;
  const active = calendar.find(isActive)?.date;
  const starts: [SlideId, string | null | undefined][] = [
    ["first-song", listen],
    ["listening", listen],
    ["top-artist", listen],
    ["top-songs", listen],
    ["watching", watch],
    ["games", firstGameDate],
    ["downloads", download],
    ["biggest-day", download],
    ["calendar", active],
    ["hours", [listen, watch].filter(Boolean).sort()[0]],
    ["personality", active],
    ["share", active],
  ];
  const since: RecapBundle["since"] = {};
  for (const [id, date] of starts) {
    const month = date ? Number(date.slice(5, 7)) - 1 : 0;
    if (month > 0) since[id] = month;
  }
  return since;
}

export async function loadRecapData(year: number): Promise<RecapBundle> {
  const range = calendarYearRange(year);
  const [summary, channels, tracks, artists, games, calendar, listenClock, watchClock, facts] =
    await Promise.all([
      statsSummary(range),
      statsTop("watching", "channel", range, 1),
      // Every tie for fifth, and the top artist's favorite wherever it ranks.
      statsTop("music", "track", range, 1000),
      statsTop("music", "artist", range, 1),
      statsTop("games", "game", range, 1),
      statsCalendar(year),
      statsClock("music", range),
      statsClock("watching", range),
      invokeScheduled<YearFacts>("recap-finale", "year_facts", { year }),
    ]);

  const totals = summary.current;
  const clock = mergeClocks(listenClock, watchClock);
  const activeDays = calendar.filter(isActive);
  const numbers = {
    listenSec: totals.listenSec.value,
    watchSec: totals.watchSec.value,
    downloads: totals.downloads.value,
    downloadBytes: totals.downloadBytes.value,
    sponsorSec: totals.sponsorSecondsSkipped.value,
    bestStreak: bestStreakIn(activeDays),
    clock,
  };
  const trackRanking = ranked(tracks);
  return {
    ...numbers,
    year,
    firstSong: facts.firstSong,
    gameSec: totals.gameSec.value,
    topArtist: played(artists)[0] ?? null,
    topTracks: trackRanking.slice(0, 5),
    trackRanking,
    topChannel: played(channels)[0] ?? null,
    topGame: played(games)[0] ?? null,
    longestGameSec: facts.longestGameSec,
    activeDays: activeDays.length,
    calendar,
    // Under half an hour is not worth calling a binge.
    binge: facts.binge && facts.binge.seconds >= 1800 ? facts.binge : null,
    biggestDay: biggestDayInYear(calendar),
    personality: derivePersonality(numbers),
    since: sinceMonths(calendar, facts.firstGameDate),
  };
}
