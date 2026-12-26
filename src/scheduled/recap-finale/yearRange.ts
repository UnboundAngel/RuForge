import type { StatsRange } from "@/lib/activityStats";

export function calendarYearRange(year: number): StatsRange {
  const from = new Date(year, 0, 1, 0, 0, 0, 0).getTime();
  const to = new Date(year, 11, 31, 23, 59, 59, 999).getTime();
  return { from, to };
}
