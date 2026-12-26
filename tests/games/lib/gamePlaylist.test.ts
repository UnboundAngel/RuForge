import { describe, expect, it } from "vitest";
import { findGamePlaylist, recommendedGamePlaylists, suggestedGamePlaylistAdds } from "../../../src/games/lib/gamePlaylist";
import { createVirtualPlaylistRecord, normalizeRecord, type VirtualPlaylistRecord } from "@/virtualPlaylists";

const v = (path: string, created = 1) => ({ path, created });

function record(paths: string[], extra: Partial<VirtualPlaylistRecord> = {}): VirtualPlaylistRecord {
  return {
    id: extra.id ?? "pl",
    title: "Elden Ring",
    items: paths.map((path) => ({ path, addedAt: 1 })),
    updatedAt: 1,
    kind: "video",
    ...extra,
  };
}

describe("suggestedGamePlaylistAdds", () => {
  const videos = [v("C:\\vids\\a.mp4"), v("C:\\vids\\b.mp4"), v("C:\\vids\\c.mp4")];

  it("suggests every video when there is no playlist", () => {
    expect(suggestedGamePlaylistAdds(videos, null)).toEqual(videos);
  });

  it("suggests every video when the playlist is empty", () => {
    expect(suggestedGamePlaylistAdds(videos, record([]))).toEqual(videos);
  });

  it("skips videos already in the playlist and keeps page order", () => {
    const out = suggestedGamePlaylistAdds(videos, record(["C:\\vids\\b.mp4"]));
    expect(out.map((x) => x.path)).toEqual(["C:\\vids\\a.mp4", "C:\\vids\\c.mp4"]);
  });

  it("matches playlist paths across slash style and casing", () => {
    const out = suggestedGamePlaylistAdds(videos, record(["c:/VIDS/a.mp4", "C:/vids/C.MP4"]));
    expect(out.map((x) => x.path)).toEqual(["C:\\vids\\b.mp4"]);
  });

  it("suggests nothing when every video is already in", () => {
    expect(suggestedGamePlaylistAdds(videos, record(videos.map((x) => x.path)))).toEqual([]);
  });

  it("lists a file once when it shows up twice", () => {
    const dupes = [v("C:\\vids\\a.mp4"), v("c:/vids/A.mp4"), v("C:\\vids\\b.mp4")];
    const out = suggestedGamePlaylistAdds(dupes, null);
    expect(out.map((x) => x.path)).toEqual(["C:\\vids\\a.mp4", "C:\\vids\\b.mp4"]);
  });

  it("ignores playlist items that are not tagged videos", () => {
    const out = suggestedGamePlaylistAdds(videos, record(["D:\\other.mp4"]));
    expect(out).toEqual(videos);
  });
});

describe("findGamePlaylist", () => {
  it("returns null when the game has no playlist", () => {
    expect(findGamePlaylist([record([], { id: "x" })], "g1")).toBeNull();
  });

  it("picks the newest video playlist for the game and skips music", () => {
    const older = record([], { id: "old", gameId: "g1", updatedAt: 5 });
    const newer = record([], { id: "new", gameId: "g1", updatedAt: 9 });
    const music = record([], { id: "m", gameId: "g1", updatedAt: 99, kind: "music" });
    const other = record([], { id: "o", gameId: "g2", updatedAt: 50 });
    expect(findGamePlaylist([older, music, newer, other], "g1")?.id).toBe("new");
  });
});

describe("recommendedGamePlaylists", () => {
  const elden = { id: "g1", name: "Elden Ring" };
  const hollow = { id: "g2", name: "Hollow Knight" };
  const stardew = { id: "g3", name: "Stardew" };

  it("skips games with no tagged videos and games whose playlist is complete", () => {
    const complete = record(["C:\\vids\\a.mp4"], { id: "pl", gameId: "g1" });
    const out = recommendedGamePlaylists(
      [
        { game: elden, videos: [v("C:\\vids\\a.mp4", 10)] },
        { game: hollow, videos: [] },
      ],
      [complete],
    );
    expect(out).toEqual([]);
  });

  it("includes create and missing-add cases, newest tagged first", () => {
    const partial = record(["C:\\vids\\old.mp4"], { id: "pl", gameId: "g2" });
    const out = recommendedGamePlaylists(
      [
        {
          game: elden,
          videos: [v("C:\\vids\\new.mp4", 100), v("C:\\vids\\older.mp4", 50)],
        },
        {
          game: hollow,
          videos: [v("C:\\vids\\fresh.mp4", 200), v("C:\\vids\\old.mp4", 20)],
        },
        { game: stardew, videos: [v("C:\\vids\\mid.mp4", 150)] },
      ],
      [partial],
    );
    expect(out.map((r) => r.game.id)).toEqual(["g2", "g3", "g1"]);
    expect(out[0]!.playlist?.id).toBe("pl");
    expect(out[0]!.missing.map((x) => x.path)).toEqual(["C:\\vids\\fresh.mp4"]);
    expect(out[1]!.playlist).toBeNull();
    expect(out[1]!.missing.map((x) => x.path)).toEqual(["C:\\vids\\mid.mp4"]);
    expect(out[2]!.missing.map((x) => x.path)).toEqual([
      "C:\\vids\\new.mp4",
      "C:\\vids\\older.mp4",
    ]);
  });
});

describe("gameId on playlist records", () => {
  it("survives normalizeRecord for video playlists", () => {
    const out = normalizeRecord(record(["a.mp4"], { gameId: "g1" }));
    expect(out?.gameId).toBe("g1");
  });

  it("is dropped from music playlists", () => {
    const out = normalizeRecord(record([], { kind: "music", gameId: "g1" }));
    expect(out?.gameId).toBeUndefined();
  });

  it("is set by createVirtualPlaylistRecord for video only", () => {
    expect(createVirtualPlaylistRecord("Elden Ring", [], 1, "video", "g1").gameId).toBe("g1");
    expect(createVirtualPlaylistRecord("Mix", [], 1, "music", "g1").gameId).toBeUndefined();
  });
});
