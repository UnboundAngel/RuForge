import { describe, expect, it } from "vitest";
import { demoRunAt, demoStatus } from "../../../src/components/welcome/welcomeDemo";
import { toolsRow, workingCarry } from "../../../src/components/welcome/welcomeSetupState";

const status = demoStatus(null);
const at = (ms: number) => toolsRow(demoRunAt(ms, status));

describe("welcome replay", () => {
  it("walks every install state in order, then lands ready", () => {
    const seen: string[] = [];
    for (let ms = 0; ms <= 14_000; ms += 50) {
      const row = at(ms);
      const label = row.kind === "working" ? workingCarry(row).replace(/\s+\d+%$/, "") : row.kind;
      if (seen[seen.length - 1] !== label) seen.push(label);
    }
    expect(seen).toEqual([
      "starting",
      "ffmpeg",
      "checking ffmpeg",
      "unpacking ffmpeg",
      "yt-dlp",
      "checking yt-dlp",
      "almost there",
      "ready",
    ]);
  });

  it("fails where asked and holds still through a stall", () => {
    expect(demoRunAt(4000, status, { failAtMs: 2800 }).phase).toBe("error");
    expect(demoRunAt(2000, status, { failAtMs: 2800 }).phase).toBe("installing");
    const stall = { atMs: 2200, forMs: 22_000 };
    expect(demoRunAt(2200, status, { stall }).fraction).toBe(demoRunAt(24_000, status, { stall }).fraction);
    expect(demoRunAt(30_000, status, { stall }).fraction).toBeGreaterThan(demoRunAt(24_000, status, { stall }).fraction);
  });

  it("never moves the progress backward", () => {
    let last = 0;
    for (let ms = 0; ms <= 14_000; ms += 50) {
      const row = at(ms);
      if (row.kind !== "working") continue;
      expect(row.percent).toBeGreaterThanOrEqual(last);
      last = row.percent;
    }
    expect(last).toBe(100);
  });
});
