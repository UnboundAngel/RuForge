import { describe, expect, it } from "vitest";
import type { FeedVideo } from "@/components/library/youtubeFeed";
import type { WatchlistUpload } from "@/watchlist/types";
import {
  dedupeShelves,
  filterBlockedShelfTitles,
  followedForGame,
  mergeNewShelfFetches,
  mergeShelfVideos,
  newShelfTitle,
  publishedWithin,
  shouldWidenNewShelf,
  titleIsBlocked,
} from "../../../src/games/components/gameSearchShelves";

const video = (
  id: string,
  title: string,
  timestamp: number | null = null,
  viewCount: number | null = null,
): FeedVideo => ({
  videoId: id,
  title,
  url: `https://www.youtube.com/watch?v=${id}`,
  channel: null,
  channelId: null,
  channelVerified: false,
  thumbnail: null,
  duration: 120,
  viewCount,
  timestamp,
});

const upload = (id: string, title: string): WatchlistUpload => ({
  videoId: id,
  channelId: "ch",
  channelTitle: "Chan",
  title,
  url: `https://www.youtube.com/watch?v=${id}`,
  thumbnail: "",
  publishedAt: 1,
  discoveredAt: 1,
  durationSec: 60,
  liveStatus: "none",
  scheduledAt: null,
  seen: false,
  autoQueued: false,
});

describe("publishedWithin", () => {
  const now = 1_700_000_000;

  it("keeps only items inside the window", () => {
    const week = publishedWithin(
      [video("a", "A", now - 2 * 86_400), video("b", "B", now - 10 * 86_400), video("c", "C", null)],
      7,
      now,
    );
    expect(week.map((v) => v.videoId)).toEqual(["a"]);
  });

  it("keeps undated results as Latest instead of emptying the shelf", () => {
    const items = [video("a", "A", null), video("b", "B", null)];
    expect(publishedWithin(items, 7, now)).toEqual(items);
    expect(newShelfTitle(items)).toBe("Latest");
  });
});

describe("title blocklist", () => {
  it("hits a blocked whole word case-insensitively", () => {
    expect(titleIsBlocked("Best EXECUTOR for Roblox 2024")).toBe(true);
    expect(titleIsBlocked("Hacked Client download")).toBe(true);
  });

  it("misses clean guide titles", () => {
    expect(titleIsBlocked("Elden Ring boss guide")).toBe(false);
    expect(titleIsBlocked("How to earn coins fast")).toBe(false);
  });

  it("hits a blocked multi-word phrase", () => {
    expect(titleIsBlocked("Get Free Robux Instantly")).toBe(true);
    expect(titleIsBlocked("Working robux generator 2024")).toBe(true);
    expect(titleIsBlocked("Keyless Script tutorial")).toBe(true);
  });

  it("respects word boundaries so substrings do not match", () => {
    expect(titleIsBlocked("Executioner build guide")).toBe(false);
    expect(titleIsBlocked("Myexecutors overview")).toBe(false);
    expect(titleIsBlocked("Freerobux tips")).toBe(false);
  });

  it("filters before callers dedupe or slice", () => {
    const out = filterBlockedShelfTitles([
      video("a", "Real guide"),
      video("b", "Free Robux giveaway"),
      video("c", "Tips and tricks"),
      video("d", "New executor update"),
    ]);
    expect(out.map((v) => v.videoId)).toEqual(["a", "c"]);
  });
});

describe("new shelf widen (second fetch)", () => {
  const now = 1_700_000_000;

  it("does not widen when the week fetch already has four hits", () => {
    const week = [
      video("a", "A", now - 1 * 86_400),
      video("b", "B", now - 2 * 86_400),
      video("c", "C", now - 3 * 86_400),
      video("d", "D", now - 4 * 86_400),
    ];
    expect(shouldWidenNewShelf(week)).toBe(false);
    expect(newShelfTitle(week, now)).toBe("New this week");
  });

  it("widens when the week fetch is sparse, merges month hits, titles New this month", () => {
    const week = [
      video("a", "A", now - 2 * 86_400),
      video("b", "B", now - 3 * 86_400),
    ];
    const month = [
      video("a", "A again", now - 2 * 86_400),
      video("c", "C", now - 10 * 86_400),
      video("d", "D", now - 20 * 86_400),
      video("e", "E", now - 25 * 86_400),
    ];
    expect(shouldWidenNewShelf(week)).toBe(true);
    const shelf = mergeNewShelfFetches(week, month);
    expect(shelf.map((v) => v.videoId)).toEqual(["a", "b", "c", "d", "e"]);
    expect(newShelfTitle(shelf, now)).toBe("New this month");
  });

  it("titles New this month when the widened shelf still has fewer than four", () => {
    const week = [video("a", "A", now - 2 * 86_400)];
    const month = [video("a", "A", now - 2 * 86_400), video("b", "B", now - 10 * 86_400)];
    expect(shouldWidenNewShelf(week)).toBe(true);
    const shelf = mergeNewShelfFetches(week, month);
    expect(shelf.map((v) => v.videoId)).toEqual(["a", "b"]);
    expect(newShelfTitle(shelf, now)).toBe("New this month");
  });

  it("skips widen for undated Latest results", () => {
    const week = [video("a", "A", null), video("b", "B", null)];
    expect(shouldWidenNewShelf(week)).toBe(false);
    expect(newShelfTitle(week)).toBe("Latest");
  });
});

describe("mergeShelfVideos", () => {
  it("dedupes by videoId and sorts by view count when views exist", () => {
    const out = mergeShelfVideos([
      [video("a", "A", null, 10), video("b", "B", null, 50)],
      [video("b", "B again", null, 50), video("c", "C", null, 30)],
    ]);
    expect(out.map((v) => v.videoId)).toEqual(["b", "c", "a"]);
  });

  it("keeps first-seen order when no view counts are present", () => {
    const out = mergeShelfVideos([
      [video("a", "A"), video("b", "B")],
      [video("c", "C"), video("a", "A again")],
    ]);
    expect(out.map((v) => v.videoId)).toEqual(["a", "b", "c"]);
  });
});

describe("followedForGame", () => {
  it("matches the game name in the title the same way scopeStillApplies normalises", () => {
    const items = followedForGame(
      [
        upload("a", "Elden   RING boss tips"),
        upload("b", "Dark Souls lore"),
        upload("c", "elden ring DLC"),
        { ...upload("d", "Elden Ring premiere"), liveStatus: "upcoming" },
      ],
      "Elden Ring",
    );
    expect(items.map((v) => v.videoId)).toEqual(["a", "c"]);
  });

  it("returns nothing when the name is blank", () => {
    expect(followedForGame([upload("a", "Elden Ring")], "   ")).toEqual([]);
  });
});

describe("dedupeShelves", () => {
  it("lets the first shelf keep a video id", () => {
    const out = dedupeShelves([
      { id: "guides", items: [video("a", "A"), video("b", "B")] },
      { id: "new", items: [video("b", "B again"), video("c", "C")] },
      { id: "followed", items: [video("a", "A again"), video("d", "D")] },
    ]);
    expect(out.map((s) => ({ id: s.id, ids: s.items.map((v) => v.videoId) }))).toEqual([
      { id: "guides", ids: ["a", "b"] },
      { id: "new", ids: ["c"] },
      { id: "followed", ids: ["d"] },
    ]);
  });
});
