import { describe, expect, it } from "vitest";
import { derivePersonality } from "./personality";
import type { ClockMatrix } from "@/lib/activityStats";

function clockAt(hourValues: Record<number, number>): ClockMatrix {
  return {
    cells: [Array.from({ length: 24 }, (_, h) => ({ value: hourValues[h] ?? 0, liveOnly: false, sampleSize: 1 }))],
  };
}

const quiet = {
  downloads: 0,
  downloadBytes: 0,
  listenSec: 0,
  watchSec: 0,
  sponsorSec: 0,
  bestStreak: 0,
  clock: clockAt({}),
};

describe("derivePersonality", () => {
  it("needs 20 hours of play or 25 downloads", () => {
    expect(derivePersonality({ ...quiet, downloads: 24, listenSec: 19 * 3600 })).toBeNull();
    expect(derivePersonality({ ...quiet, downloads: 25 })?.label).toBe("The Collector");
    expect(derivePersonality({ ...quiet, listenSec: 10 * 3600, watchSec: 10 * 3600 })).not.toBeNull();
  });

  it("never calls under a minute of video a binge", () => {
    expect(derivePersonality({ ...quiet, downloads: 35, watchSec: 49 })?.label).toBe("The Collector");
  });

  it("says why with the number", () => {
    expect(derivePersonality({ ...quiet, downloads: 500 })?.blurb).toBe("You downloaded 500 files this year.");
  });

  it("picks night owl only when over half of play is at night", () => {
    const base = { ...quiet, listenSec: 30 * 3600 };
    expect(derivePersonality({ ...base, clock: clockAt({ 23: 60, 12: 40 }) })?.label).toBe("The Night Owl");
    expect(derivePersonality({ ...base, clock: clockAt({ 23: 50, 12: 50 }) })?.label).not.toBe("The Night Owl");
  });
});
