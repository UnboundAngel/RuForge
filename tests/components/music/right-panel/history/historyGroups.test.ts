import { describe, expect, it } from "vitest";

import type { PlayHistoryEntry } from "../../../../../src/components/music/musicPlayHistory";
import { groupByDay, playedAtLabel } from "../../../../../src/components/music/right-panel/history/historyGroups";

const NOW = new Date(2026, 11, 12, 1, 0).getTime();
const HOUR = 60 * 60 * 1000;

const entry = (key: string, playedAt: number): PlayHistoryEntry => ({
  path: `/m/${key}.mp3`,
  identityKey: key,
  title: key,
  artist: "a",
  playedAt,
  playCount: 1,
});

describe("groupByDay", () => {
  it("splits on calendar days, not 24 hour windows", () => {
    const groups = groupByDay([entry("late", NOW - 2 * HOUR), entry("now", NOW - 10 * 60_000)], NOW);
    expect(groups.map((g) => g.label)).toEqual(["Today", "Yesterday"]);
    expect(groups[0].entries.map((e) => e.identityKey)).toEqual(["now"]);
  });

  it("puts anything a week or older under Earlier", () => {
    const groups = groupByDay([entry("old", NOW - 30 * 24 * HOUR), entry("older", NOW - 60 * 24 * HOUR)], NOW);
    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe("Earlier");
    expect(groups[0].entries.map((e) => e.identityKey)).toEqual(["old", "older"]);
  });

  it("returns nothing for no history", () => {
    expect(groupByDay([], NOW)).toEqual([]);
  });
});

describe("playedAtLabel", () => {
  it("is relative within today", () => {
    expect(playedAtLabel(NOW - 20_000, NOW)).toBe("just now");
    expect(playedAtLabel(NOW - 12 * 60_000, NOW)).toBe("12 min ago");
  });
});
