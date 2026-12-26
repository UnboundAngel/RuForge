import { describe, expect, it } from "vitest";
import type { VirtualPlaylistRecord } from "@/virtualPlaylists";
import { hasFinishedDownload, hasUserPlaylist } from "../../../src/components/starter/starterSignals";

const rec = (over: Partial<VirtualPlaylistRecord>): VirtualPlaylistRecord => ({
  id: "p1",
  title: "Mine",
  items: [],
  updatedAt: 1,
  ...over,
});

describe("starter signals", () => {
  it("counts a user playlist but not system, watch later, folder mirrors or game lists", () => {
    expect(hasUserPlaylist([])).toBe(false);
    expect(hasUserPlaylist([rec({ id: "watch-later" }), rec({ system: true }), rec({ sourceFolder: "x" })])).toBe(false);
    expect(hasUserPlaylist([rec({ gameId: "g" }), rec({ kind: "music", dismissed: true })])).toBe(false);
    expect(hasUserPlaylist([rec({}), rec({ id: "watch-later" })])).toBe(true);
    expect(hasUserPlaylist([rec({ kind: "music" })])).toBe(true);
  });

  it("counts only a completed download", () => {
    expect(hasFinishedDownload([{ status: "queued" }, { status: "failed" }])).toBe(false);
    expect(hasFinishedDownload([{ status: "queued" }, { status: "completed" }])).toBe(true);
  });
});
