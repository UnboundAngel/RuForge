import { describe, expect, it } from "vitest";
import { recapFixture } from "./recapFixture";
import { slidePlan } from "./slidePlan";
import type { RecapBundle } from "./types";

const empty: RecapBundle = {
  ...recapFixture(2026),
  firstSong: null,
  listenSec: 0,
  watchSec: 0,
  gameSec: 0,
  downloads: 0,
  topArtist: null,
  topTracks: [],
  topChannel: null,
  activeDays: 0,
  clock: { cells: [] },
  binge: null,
  biggestDay: null,
  personality: null,
};

describe("slidePlan", () => {
  it("shows all 13 slides for a full library", () => {
    const plan = slidePlan(recapFixture(2026));
    expect(plan).toHaveLength(13);
    expect(plan?.[0]).toBe("opener");
    expect(plan?.[12]).toBe("share");
  });

  it("needs 3 slides with data", () => {
    expect(slidePlan(empty)).toBeNull();
    expect(slidePlan({ ...empty, downloads: 2, activeDays: 1 })).toBeNull();
    expect(slidePlan({ ...empty, downloads: 2, activeDays: 1, listenSec: 3600 })).toEqual([
      "opener",
      "listening",
      "downloads",
      "calendar",
      "share",
    ]);
  });

  it("keeps watching for a top channel under 1 hour", () => {
    const topChannel = recapFixture(2026).topChannel;
    expect(slidePlan({ ...empty, topChannel, downloads: 1, activeDays: 1 })).toContain("watching");
  });
});
