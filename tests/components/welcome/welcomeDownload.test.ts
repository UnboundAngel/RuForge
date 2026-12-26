import { describe, expect, it } from "vitest";
import { BAD_LINK_COPY, deriveDownloadPhase, parseWelcomeLink } from "../../../src/components/welcome/welcomeDownloadPhase";

const job = (over: Record<string, unknown> = {}) =>
  ({ status: "downloading", approval: "auto", progress: null, ...over }) as Parameters<typeof deriveDownloadPhase>[1];

describe("parseWelcomeLink", () => {
  it("accepts a watch url and a share link", () => {
    expect(parseWelcomeLink("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toMatchObject({ ok: true });
    expect(parseWelcomeLink("see https://youtu.be/dQw4w9WgXcQ ok")).toMatchObject({ ok: true });
  });

  it("rejects text, other sites and playlist-only links with the bad-link copy", () => {
    for (const text of ["", "hello", "https://vimeo.com/123", "https://www.youtube.com/playlist?list=PL1234567890ABCDEFG"]) {
      expect(parseWelcomeLink(text)).toEqual({ ok: false, error: BAD_LINK_COPY });
    }
  });
});

describe("deriveDownloadPhase", () => {
  const tracked = { jobId: "dl-1", failed: false };

  it("is idle with nothing tracked", () => {
    expect(deriveDownloadPhase(null, undefined, false).phase).toBe("idle");
  });

  it("fails when the start was refused or the job failed", () => {
    expect(deriveDownloadPhase({ jobId: null, failed: true }, undefined, false).phase).toBe("failed");
    expect(deriveDownloadPhase(tracked, job({ status: "failed" }), false).phase).toBe("failed");
    expect(deriveDownloadPhase(tracked, job({ status: "timed_out" }), false).phase).toBe("failed");
  });

  it("waits while the job is held for the tools", () => {
    expect(deriveDownloadPhase(tracked, job({ status: "queued", approval: "held" }), false).phase).toBe("waiting-tools");
  });

  it("reports clamped progress while downloading", () => {
    expect(deriveDownloadPhase(tracked, job({ progress: { percentage: 41.6 } }), false)).toEqual({ phase: "downloading", percent: 42 });
    expect(deriveDownloadPhase(tracked, job({ progress: { percentage: 140 } }), false).percent).toBe(100);
    expect(deriveDownloadPhase(tracked, job({ status: "queued" }), false).percent).toBe(0);
  });

  it("is done once the job has left the queue and the video is in the library", () => {
    expect(deriveDownloadPhase(tracked, undefined, true)).toEqual({ phase: "done", percent: 100 });
    expect(deriveDownloadPhase(tracked, job({ status: "skipped" }), false).phase).toBe("done");
  });

  it("goes back to idle when the job vanished without a file, a cancel", () => {
    expect(deriveDownloadPhase(tracked, undefined, false)).toEqual({ phase: "idle", percent: 0 });
  });
});
