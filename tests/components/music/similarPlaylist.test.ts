import { describe, expect, it, vi } from "vitest";
import type { VirtualPlaylistRecord } from "@/virtualPlaylists";

vi.mock("@/components/ConfirmDialog", () => ({ askConfirm: vi.fn() }));
vi.mock("@/store/ruforgeStore", () => ({ useRuforgeStore: { getState: vi.fn() } }));

const { findSimilarMusicPlaylist } = await import("../../../src/components/music/similarPlaylist");

const rec = (id: string, title: string, paths: string[], extra: Partial<VirtualPlaylistRecord> = {}): VirtualPlaylistRecord => ({
  id,
  title,
  items: paths.map((path) => ({ path, addedAt: 0 })),
  updatedAt: 0,
  kind: "music",
  ...extra,
});
const p = (n: number) => Array.from({ length: n }, (_, i) => `C:\\Music\\s${i}.mp3`);

describe("findSimilarMusicPlaylist", () => {
  it("finds an exact copy", () => {
    expect(findSimilarMusicPlaylist([rec("a", "Yeat", p(10))], "Yeat", p(10))?.record.id).toBe("a");
  });

  it("matches songs whatever the name and path casing", () => {
    const hit = findSimilarMusicPlaylist([rec("a", "Gym", p(10))], "Workout", p(9).map((x) => x.toLowerCase().replace(/\\/g, "/")));
    expect(hit?.shared).toBe(9);
  });

  it("matches a near name with some songs in common", () => {
    expect(findSimilarMusicPlaylist([rec("a", "Yeat!", p(10))], "yeat (2)", [...p(4), "D:\\x.mp3"])?.record.id).toBe("a");
  });

  it("matches a same-named empty playlist", () => {
    expect(findSimilarMusicPlaylist([rec("a", "Road trip", [])], "Road Trip", p(5))?.record.id).toBe("a");
  });

  it("ignores unrelated playlists and a single shared song", () => {
    const records = [rec("a", "Chill", p(20)), rec("b", "Rap", ["D:\\r.mp3"])];
    expect(findSimilarMusicPlaylist(records, "New mix", [p(1)[0], "D:\\n1.mp3", "D:\\n2.mp3"])).toBeNull();
  });

  it("keeps numbered default names apart", () => {
    expect(findSimilarMusicPlaylist([rec("a", "My Playlist #1", [])], "My Playlist #2", p(3))).toBeNull();
  });

  it("skips video, dismissed and system playlists", () => {
    const records = [
      rec("v", "Yeat", p(10), { kind: "video" }),
      rec("d", "Yeat", p(10), { dismissed: true }),
      rec("s", "Yeat", p(10), { system: true }),
    ];
    expect(findSimilarMusicPlaylist(records, "Yeat", p(10))).toBeNull();
  });

  it("picks the playlist with the most songs in common", () => {
    const records = [rec("a", "One", p(6)), rec("b", "Two", p(10))];
    expect(findSimilarMusicPlaylist(records, "Three", p(10))?.record.id).toBe("b");
  });
});
