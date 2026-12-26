import { describe, expect, it } from "vitest";
import type { DownloadJob, DownloadJobOptions } from "../../../../src/downloadQueue";
import { normalizePersistedOptions } from "../../../../src/downloadQueueOptions";
import { queueLinkOf } from "../../../../src/components/downloader/view/queueLink";

const LIST = "https://www.youtube.com/playlist?list=PLabc";

function job(id: string, options: Partial<DownloadJobOptions> = {}): DownloadJob {
  return {
    id,
    url: `https://www.youtube.com/watch?v=${id}`,
    status: "queued",
    approval: "held",
    progress: null,
    createdAt: 0,
    options: { ...options } as DownloadJobOptions,
  };
}

describe("queueLinkOf: the link chip for a waiting queue after a reload", () => {
  it("a lone video uses its own link", () => {
    expect(queueLinkOf([job("a")])).toBe("https://www.youtube.com/watch?v=a");
  });

  it("a playlist uses the link every row was queued from", () => {
    const rows = [job("a", { playlistSourceUrl: LIST }), job("b", { playlistSourceUrl: LIST })];
    expect(queueLinkOf(rows)).toBe(LIST);
  });

  it("mixed or pre-fix rows have no shared link", () => {
    expect(queueLinkOf([job("a", { playlistSourceUrl: LIST }), job("b")])).toBeNull();
    expect(queueLinkOf([job("a"), job("b")])).toBeNull();
    expect(queueLinkOf([])).toBeNull();
  });

  it("the source link survives the persisted-options pass on load", () => {
    const opts = { playlistSourceUrl: LIST, playlistTitle: "Mix" } as DownloadJobOptions;
    expect(normalizePersistedOptions(opts).playlistSourceUrl).toBe(LIST);
  });
});
