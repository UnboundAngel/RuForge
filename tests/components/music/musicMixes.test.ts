import { describe, expect, it } from "vitest";
import type { MediaFile } from "@/types";
import type { ListenStat } from "../../../src/components/music/musicListenStats";
import { buildMixLookup, forgottenFavoritesMix, mixArtistLine, onRepeatMix } from "../../../src/components/music/musicMixes";

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_000 * DAY;

const file = (path: string, artist = "A"): MediaFile =>
  ({ path, name: path, artist } as MediaFile);
const stat = (key: string, playCount: number, daysAgo: number): ListenStat => ({
  identityKey: key, path: key, title: key, artist: "", playCount, listenTimeSec: 0, lastPlayed: NOW - daysAgo * DAY,
});
const files = ["a", "b", "c", "d"].map((p) => file(p));
const lookup = buildMixLookup(files, (f) => f.path);

describe("onRepeatMix", () => {
  it("keeps recent songs with three or more plays, most played first", () => {
    const stats = [stat("a", 3, 2), stat("b", 9, 5), stat("c", 2, 1), stat("d", 20, 40)];
    expect(onRepeatMix(stats, lookup, NOW).map((f) => f.path)).toEqual(["b", "a"]);
  });
});

describe("forgottenFavoritesMix", () => {
  it("picks liked songs unplayed for 90 days, counting never-played from the like", () => {
    const liked = [
      { identityKey: "a", path: "a", likedAt: NOW - 200 * DAY },
      { identityKey: "b", path: "b", likedAt: NOW - 200 * DAY },
      { identityKey: "c", path: "c", likedAt: NOW - 10 * DAY },
      { identityKey: "d", path: "d", likedAt: NOW - 300 * DAY },
    ];
    const stats = [stat("a", 5, 100), stat("b", 5, 3)];
    expect(forgottenFavoritesMix(liked, stats, lookup, NOW).map((f) => f.path)).toEqual(["d", "a"]);
  });
});

describe("mixArtistLine", () => {
  it("credits two artists and more", () => {
    const fs = [file("1", "X"), file("2", "Y"), file("3", "X"), file("4", "Z")];
    expect(mixArtistLine(fs, (f) => f.artist ?? "")).toBe("X, Y and more");
    expect(mixArtistLine(fs.slice(0, 2), (f) => f.artist ?? "")).toBe("X and Y");
  });
});
