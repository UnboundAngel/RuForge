import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PENDING_GAME_TAG_TTL_MS,
  addPendingGameTag,
  readPendingGameTags,
  takePendingGameTag,
} from "../../../src/games/lib/pendingGameTags";

describe("pending game tags", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("adds an entry", () => {
    addPendingGameTag("vid1", "g1", 1000);
    expect(readPendingGameTags()).toEqual([{ videoId: "vid1", gameId: "g1", at: 1000 }]);
  });

  it("dedupes by video id, newest wins", () => {
    addPendingGameTag("vid1", "g1", 1000);
    addPendingGameTag("vid2", "g1", 1500);
    addPendingGameTag("vid1", "g2", 2000);
    expect(readPendingGameTags()).toEqual([
      { videoId: "vid2", gameId: "g1", at: 1500 },
      { videoId: "vid1", gameId: "g2", at: 2000 },
    ]);
  });

  it("take returns the entry and removes it", () => {
    addPendingGameTag("vid1", "g1", 1000);
    addPendingGameTag("vid2", "g2", 1000);
    expect(takePendingGameTag("vid1", 1000)).toEqual({ videoId: "vid1", gameId: "g1", at: 1000 });
    expect(takePendingGameTag("vid1", 1000)).toBeNull();
    expect(readPendingGameTags().map((p) => p.videoId)).toEqual(["vid2"]);
    expect(takePendingGameTag(undefined, 1000)).toBeNull();
    expect(takePendingGameTag("missing", 1000)).toBeNull();
  });

  it("expires entries after seven days", () => {
    addPendingGameTag("vid1", "g1", 1000);
    expect(takePendingGameTag("vid1", 1001 + PENDING_GAME_TAG_TTL_MS)).toBeNull();
    expect(readPendingGameTags()).toEqual([]);

    addPendingGameTag("vid2", "g1", 1000);
    expect(takePendingGameTag("vid2", 1000 + PENDING_GAME_TAG_TTL_MS)?.gameId).toBe("g1");

    addPendingGameTag("old", "g1", 1000);
    addPendingGameTag("new", "g1", 2000 + PENDING_GAME_TAG_TTL_MS);
    expect(readPendingGameTags().map((p) => p.videoId)).toEqual(["new"]);
  });
});
