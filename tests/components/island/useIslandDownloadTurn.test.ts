import { describe, expect, it } from "vitest";

import type { IslandDownload } from "../../../src/components/island/IslandDownloadContent";
import { islandDownloadMilestone } from "../../../src/components/island/useIslandDownloadTurn";

function dl(patch: Partial<IslandDownload>): IslandDownload {
  return { key: "a", title: "Song", thumbnail: null, pct: null, waiting: false, remaining: 0, jobs: [], ...patch };
}

describe("islandDownloadMilestone", () => {
  it("only moves at a quarter of progress", () => {
    expect(islandDownloadMilestone(dl({ pct: 10 }))).toBe(islandDownloadMilestone(dl({ pct: 24 })));
    expect(islandDownloadMilestone(dl({ pct: 24 }))).not.toBe(islandDownloadMilestone(dl({ pct: 25 })));
    expect(islandDownloadMilestone(dl({ pct: 51 }))).not.toBe(islandDownloadMilestone(dl({ pct: 76 })));
  });

  it("moves when the download starts or the lead job changes", () => {
    expect(islandDownloadMilestone(dl({ waiting: true }))).not.toBe(islandDownloadMilestone(dl({})));
    expect(islandDownloadMilestone(dl({ key: "a" }))).not.toBe(islandDownloadMilestone(dl({ key: "b" })));
    expect(islandDownloadMilestone(null)).toBeNull();
  });

  it("moves when the lead finishes, and again for each song in a fast run", () => {
    expect(islandDownloadMilestone(dl({ pct: 100 }))).not.toBe(islandDownloadMilestone(dl({ pct: 100, doneCount: 1 })));
    expect(islandDownloadMilestone(dl({ key: "a", doneCount: 1 }))).not.toBe(
      islandDownloadMilestone(dl({ key: "b", doneCount: 2 })),
    );
  });
});
