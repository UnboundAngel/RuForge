import { describe, expect, it } from "vitest";
import {
  gameVideoCounts,
  gameVideos,
  gamesByRecentVideo,
  isBrowseTab,
  latestGameVideos,
  playerReturnTab,
  tagDestination,
  videoCountLabel,
} from "../../../src/games/lib/gamesRoute";
import { gameTagId, videoKey, type VideoTagRef } from "@/lib/libraryTags";

const file = (path: string, created: number) => ({ path, created });
const tag = (gameId: string): VideoTagRef => ({ tagId: gameTagId(gameId), source: "manual" });

const a = file("D:/v/a.mp4", 100);
const b = file("D:/v/b.mp4", 300);
const c = file("D:/v/c.mp4", 200);
const d = file("D:/v/d.mp4", 400);
const files = [a, b, c, d];
const index: Record<string, VideoTagRef[]> = {
  [videoKey(a)]: [tag("hollow-knight")],
  [videoKey(b)]: [tag("minecraft-java"), tag("minecraft-java"), { tagId: "tag_plain", source: "manual" }],
  [videoKey(c)]: [tag("hollow-knight"), tag("minecraft-java")],
};

describe("tagDestination", () => {
  it("sends game tags to the game page Videos tab", () => {
    expect(tagDestination(gameTagId("hollow-knight"))).toEqual({ view: "games", gameId: "hollow-knight", tab: "videos" });
  });

  it("keeps plain tags on the library tag page", () => {
    expect(tagDestination("tag_speedruns")).toEqual({ view: "media", tagId: "tag_speedruns" });
  });

  it("treats an empty game id as a plain tag", () => {
    expect(tagDestination(gameTagId(""))).toEqual({ view: "media", tagId: gameTagId("") });
  });
});

describe("browse tabs", () => {
  it("only media and games are browse tabs", () => {
    expect(isBrowseTab("media")).toBe(true);
    expect(isBrowseTab("games")).toBe(true);
    expect(isBrowseTab("player")).toBe(false);
  });

  it("closing the player returns to where the video was opened", () => {
    expect(playerReturnTab("games")).toBe("games");
    expect(playerReturnTab("media")).toBe("media");
    expect(playerReturnTab(undefined)).toBe("media");
  });
});

describe("game videos", () => {
  it("lists a game's videos newest first", () => {
    expect(gameVideos(files, index, "hollow-knight")).toEqual([c, a]);
    expect(gameVideos(files, index, "minecraft-java")).toEqual([b, c]);
    expect(gameVideos(files, index, "celeste")).toEqual([]);
  });

  it("matches by YouTube id when the file has one", () => {
    const yt = { path: "D:/elsewhere.mp4", sourceId: "dQw4w9WgXcQ", created: 1 };
    const ytIndex = { [videoKey({ path: "x", sourceId: "dQw4w9WgXcQ" })]: [tag("hollow-knight")] };
    expect(gameVideos([yt], ytIndex, "hollow-knight")).toEqual([yt]);
  });

  it("counts each video once per game", () => {
    const counts = gameVideoCounts(files, index);
    expect(counts.get("hollow-knight")).toBe(2);
    expect(counts.get("minecraft-java")).toBe(2);
    expect(counts.has("tag_plain")).toBe(false);
    expect(counts.size).toBe(2);
  });

  it("takes the newest tagged videos across the given games", () => {
    expect(latestGameVideos(files, index, ["hollow-knight", "minecraft-java"], 2)).toEqual([b, c]);
    expect(latestGameVideos(files, index, ["hollow-knight"], 10)).toEqual([c, a]);
    expect(latestGameVideos(files, index, ["hollow-knight"], -1)).toEqual([]);
    expect(latestGameVideos(files, index, [], 10)).toEqual([]);
  });

  it("orders games by their newest video, then library order", () => {
    const games = [{ id: "celeste" }, { id: "hollow-knight" }, { id: "terraria" }, { id: "minecraft-java" }];
    expect(gamesByRecentVideo(games, files, index).map((g) => g.id)).toEqual([
      "minecraft-java",
      "hollow-knight",
      "celeste",
      "terraria",
    ]);
  });

  it("labels counts", () => {
    expect(videoCountLabel(0)).toBe("No videos yet");
    expect(videoCountLabel(1)).toBe("1 video");
    expect(videoCountLabel(12)).toBe("12 videos");
  });
});
