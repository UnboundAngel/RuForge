import type { PlayHistoryEntry } from "../../musicPlayHistory";

export type HistoryGroup = { label: string; entries: PlayHistoryEntry[] };

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: "long" });
const CLOCK = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const MONTH_DAY = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** How many calendar days ago, counted at midnight so 11pm yesterday is 1 even at 1am. */
function daysAgo(playedAt: number, now: number): number {
  return Math.round((startOfDay(now) - startOfDay(playedAt)) / DAY_MS);
}

function dayLabel(days: number, playedAt: number): string {
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return WEEKDAY.format(playedAt);
  return "Earlier";
}

/** Newest first, bucketed into Today, Yesterday, the weekdays of this week, then Earlier. */
export function groupByDay(entries: PlayHistoryEntry[], now: number): HistoryGroup[] {
  const sorted = [...entries].sort((a, b) => b.playedAt - a.playedAt);
  const groups: HistoryGroup[] = [];
  for (const entry of sorted) {
    const label = dayLabel(daysAgo(entry.playedAt, now), entry.playedAt);
    const last = groups[groups.length - 1];
    if (last?.label === label) last.entries.push(entry);
    else groups.push({ label, entries: [entry] });
  }
  return groups;
}

/** Right-hand time on a Latest row: relative today, a clock time this week, a date before that. */
export function playedAtLabel(playedAt: number, now: number): string {
  const days = daysAgo(playedAt, now);
  if (days >= 7) return MONTH_DAY.format(playedAt);
  if (days > 0) return CLOCK.format(playedAt);
  const minutes = Math.floor((now - playedAt) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.floor(minutes / 60)} hr ago`;
}
