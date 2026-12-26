import { describe, expect, it } from "vitest";
import type { RankStats } from "../../../../src/games/lib/ranks/rankStats";
import { globalRanks, valueLabel } from "../../../../src/games/lib/ranks/resolve";

const stats: RankStats = {
  games: [],
  gamesPlayed: 3,
  playSec: 3600 * 122,
  watchSec: 3600 * 6.13,
  videosWatched: 11,
  firstSeen: null,
  steamPlay: false,
};

const byId = (shelf: number, s = stats) => Object.fromEntries(globalRanks(s, shelf).map((r) => [r.category.id, r]));

describe("globalRanks", () => {
  it("reads watch time as every video watched, with no caveat", () => {
    const watch = byId(20).watchTime;
    expect(valueLabel(watch)).toBe("6 hours watched");
    expect(watch.note).toBeUndefined();
  });

  it("says how many shelf games variety has seen played", () => {
    expect(byId(20).variety.note).toBe("3 of the 20 games on your shelf (counts play only while RuForge was open)");
    expect(byId(1).variety.note).toBe("Counts games played only while RuForge was open");
    expect(byId(20).playTime.note).toBe("Counts time played only while RuForge was open");
  });

  it("drops the RuForge-only caveat once Steam playtime counts", () => {
    const steam = { ...stats, gamesPlayed: 19, steamPlay: true };
    expect(byId(20, steam).variety.note).toBe("19 of the 20 games on your shelf");
    expect(byId(1, steam).variety.note).toBeUndefined();
    expect(byId(20, steam).playTime.note).toBe("Includes your Steam playtime");
  });
});
