import { laddersFor, type RankCategory, type RankTier, type RankUnit } from "./ladders";
import type { GameRankRow, RankStats } from "./rankStats";

export type ResolvedRank = {
  category: RankCategory;
  /** Raw value in the ladder's unit. */
  value: number;
  /** Index of the reached tier, or -1 before the first. */
  tier: number;
  next: RankTier | null;
  /** 0..1 from the reached tier to the next. */
  progress: number;
  /** What the number leaves out, when that is not obvious. */
  note?: string;
};

const MONTH_MS = 1000 * 60 * 60 * 24 * 30.4375;

export function monthsSince(ts: number | null, now = Date.now()): number {
  if (ts == null || ts <= 0) return 0;
  return Math.max(0, Math.floor((now - ts) / MONTH_MS));
}

export function resolveRank(category: RankCategory, value: number): ResolvedRank {
  let tier = -1;
  category.tiers.forEach((t, i) => {
    if (value >= t.at) tier = i;
  });
  const next = category.tiers[tier + 1] ?? null;
  const floor = tier >= 0 ? category.tiers[tier].at : 0;
  const progress = next ? Math.min(1, Math.max(0, (value - floor) / (next.at - floor))) : 1;
  return { category, value, tier, next, progress };
}

const OPEN_ONLY = "only while RuForge was open";

/** `shelfSize` is how many games are on the shelf, so Game Variety can say how many of them it has seen played. */
export function globalRanks(stats: RankStats, shelfSize: number, now = Date.now()): ResolvedRank[] {
  const values: Record<string, number> = {
    variety: stats.gamesPlayed,
    playTime: stats.playSec / 3600,
    accountAge: monthsSince(stats.firstSeen, now),
    watchTime: stats.watchSec / 3600,
  };
  // Without Steam's own playtime, only sessions RuForge saw count.
  const caveat = stats.steamPlay ? "" : ` (counts play ${OPEN_ONLY})`;
  const onShelf = shelfSize >= stats.gamesPlayed && shelfSize > 0;
  const notes: Record<string, string | undefined> = {
    variety: onShelf
      ? `${whole.format(stats.gamesPlayed)} of the ${plural(shelfSize, "game")} on your shelf${caveat}`
      : (caveat && `Counts games played ${OPEN_ONLY}`) || undefined,
    playTime: stats.steamPlay ? "Includes your Steam playtime" : `Counts time played ${OPEN_ONLY}`,
  };
  return laddersFor("global").map((c) => ({ ...resolveRank(c, values[c.id] ?? 0), note: notes[c.id] }));
}

export function gameRanks(row: GameRankRow | null): ResolvedRank[] {
  const values: Record<string, number> = {
    gameTime: (row?.playSec ?? 0) / 3600,
    gameVideos: row?.videosWatched ?? 0,
  };
  return laddersFor("game").map((c) => resolveRank(c, values[c.id] ?? 0));
}

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

function plural(n: number, one: string, many = `${one}s`): string {
  return `${whole.format(n)} ${n === 1 ? one : many}`;
}

export function formatMonths(months: number): string {
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (!y && !m) return "Under a month";
  return [y ? plural(y, "year") : null, m ? plural(m, "month") : null].filter(Boolean).join(" ");
}

/** A threshold or value in its unit: "40 games", "2,000 hours", "3 years". */
export function amountLabel(unit: RankUnit, n: number): string {
  switch (unit) {
    case "games":
      return plural(n, "game");
    case "videos":
      return plural(n, "video");
    case "months":
      return n === 0 ? "Day one" : formatMonths(n);
    case "hours":
      return n > 0 && n < 1 ? `${whole.format(Math.max(1, n * 60))} min` : plural(Math.floor(n), "hour");
  }
}

/** The number behind a rank, in the category's voice: "40 games played", "3 years 9 months". */
export function valueLabel(rank: ResolvedRank): string {
  const { category, value } = rank;
  if (category.unit === "months") return formatMonths(value);
  return `${amountLabel(category.unit, value)} ${category.verb}`;
}

export function rankTooltip(rank: ResolvedRank): string {
  const name = rank.tier >= 0 ? rank.category.tiers[rank.tier].name : "Unranked";
  return `${rank.category.label} · ${name} · ${valueLabel(rank)}`;
}

/** What is left to reach the next tier: "12 more games", "1 year 2 months". */
export function remainingLabel(rank: ResolvedRank): string | null {
  if (!rank.next) return null;
  const left = rank.next.at - rank.value;
  if (rank.category.unit === "hours") return `${amountLabel("hours", left >= 1 ? Math.ceil(left) : left)} to go`;
  return `${amountLabel(rank.category.unit, Math.max(Math.ceil(left), 1))} to go`;
}

/** Footer line under a rank's track: "Steady in 29 hours", or the top tier reached. */
export function nextLabel(rank: ResolvedRank): string {
  if (!rank.next) return "Top rank";
  const left = remainingLabel(rank)?.replace(/ to go$/, "") ?? "";
  return `${rank.next.name} in ${left}`;
}

/** Play time read like a launcher: "4 min", "1 h 12 min", "214 h". */
export function formatPlayTime(sec: number): string {
  const min = Math.floor(sec / 60);
  if (min < 1) return sec > 0 ? "Under a minute" : "0 min";
  const h = Math.floor(min / 60);
  if (!h) return `${min} min`;
  if (h >= 100) return `${whole.format(h)} h`;
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

const dayFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const yearDayFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

/** "Today", "Yesterday", "Oct 13", or with the year when it is not this one. */
export function formatDay(ts: number | null, now = Date.now()): string {
  if (ts == null || ts <= 0) return "Never";
  const day = new Date(ts);
  const today = new Date(now);
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((startOf(today) - startOf(day)) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return day.getFullYear() === today.getFullYear() ? dayFormat.format(day) : yearDayFormat.format(day);
}
