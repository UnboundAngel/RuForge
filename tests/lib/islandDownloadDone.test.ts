import { afterEach, describe, expect, it, vi } from "vitest";

import type { DownloadJob } from "@/downloadQueue";

const muted = vi.hoisted(() => ({ downloads: false }));
vi.mock("@/notifications/mute", () => ({ isMuted: () => muted.downloads }));

import {
  endIslandDoneStreak,
  getIslandDoneStreak,
  ISLAND_DONE_FINAL_MS,
  ISLAND_DONE_HOLD_MS,
  islandDoneLeft,
  noteIslandDownloadDone,
} from "../../src/lib/islandDownloadDone";

function job(id: string, title: string): DownloadJob {
  return { id, title, metadata: { title, thumbnail: `${id}.jpg` } } as unknown as DownloadJob;
}

afterEach(() => {
  endIslandDoneStreak();
  muted.downloads = false;
});

describe("island download done streak", () => {
  it("counts back-to-back finishes and keeps the newest song up front", () => {
    noteIslandDownloadDone(job("a", "First"), 1000);
    noteIslandDownloadDone(job("b", "Second"), 1500);
    expect(getIslandDoneStreak()).toMatchObject({ key: "b", title: "Second", thumbnail: "b.jpg", count: 2, at: 1500 });
  });

  it("starts over once the streak ends", () => {
    noteIslandDownloadDone(job("a", "First"), 1000);
    endIslandDoneStreak();
    noteIslandDownloadDone(job("b", "Second"), 9000);
    expect(getIslandDoneStreak()?.count).toBe(1);
  });

  it("stays quiet when download notices are muted", () => {
    muted.downloads = true;
    noteIslandDownloadDone(job("a", "First"), 1000);
    expect(getIslandDoneStreak()).toBeNull();
  });

  it("holds briefly with more queued and longer when the queue is empty", () => {
    noteIslandDownloadDone(job("a", "First"), 1000);
    const done = getIslandDoneStreak();
    expect(islandDoneLeft(done, 2, 1000)).toBe(ISLAND_DONE_HOLD_MS);
    expect(islandDoneLeft(done, 0, 1000)).toBe(ISLAND_DONE_FINAL_MS);
    expect(islandDoneLeft(done, 0, 1000 + ISLAND_DONE_FINAL_MS + 1)).toBe(0);
    expect(islandDoneLeft(null, 0, 1000)).toBe(0);
  });
});
