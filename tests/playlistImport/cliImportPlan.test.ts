import { describe, expect, it } from "vitest";
import sampleJson from "../../docs/ruforge/playlist-import-sample.json";
import { planCliImport } from "../../src/playlistImport/cliImportPlan";

/** The same file the terminal check is tested against in `src-tauri/test-harness/playlist-import-cli/`. */
const sample = JSON.stringify(sampleJson);

describe("planCliImport", () => {
  it("opens the documented sample file in the review", () => {
    const plan = planCliImport(sample);
    if (plan.kind !== "review") throw new Error(plan.error);
    expect(plan.parsed.name).toBe("Late Night Drive");
    expect(plan.parsed.tracks.map((t) => t.title)).toEqual(["Blinding Lights", "Midnight City", "Nightcall"]);
  });

  it("puts text the parser rejects in the paste box with the reason", () => {
    const plan = planCliImport('{"hello": 1}');
    expect(plan.kind).toBe("paste");
    if (plan.kind === "paste") {
      expect(plan.draft).toBe('{"hello": 1}');
      expect(plan.error).toMatch(/RuForge playlist/);
    }
  });
});
