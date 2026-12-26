import { describe, expect, it, vi } from "vitest";

vi.mock("@/store/ruforgeStore", () => ({ useRuforgeStore: {} }));

import type { DownloadJob } from "@/downloadQueue";
import { markMusicDownloadManualCancel } from "@/lib/musicDownloadManualCancel";
import { detectDownloadJobCelebrations } from "../../src/hooks/useMusicDownloadCelebrations";

const job = (n: number, status: DownloadJob["status"] = "queued") =>
  ({ id: `j${n}`, url: `https://www.youtube.com/watch?v=abcdefghi${String(n).padStart(2, "0")}`, status }) as DownloadJob;

describe("detectDownloadJobCelebrations on queue removal", () => {
  it("lets one removed row cancel-celebrate", () => {
    const prev = [job(1), job(2)];
    markMusicDownloadManualCancel(prev[0]!.url);
    const out = detectDownloadJobCelebrations(prev, [prev[1]!]);
    expect(out.map((c) => c.kind)).toEqual(["cancel"]);
  });

  it("holds nothing when several rows are removed at once", () => {
    const prev = [job(3), job(4), job(5)];
    for (const j of prev) markMusicDownloadManualCancel(j.url);
    expect(detectDownloadJobCelebrations(prev, [])).toEqual([]);
  });

  it("removing a row that is already gone changes nothing", () => {
    const prev = [job(6)];
    expect(detectDownloadJobCelebrations([], prev)).toEqual([]);
    expect(detectDownloadJobCelebrations(prev, prev)).toEqual([]);
  });
});
