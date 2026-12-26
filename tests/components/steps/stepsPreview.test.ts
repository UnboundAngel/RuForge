import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { previewQuestRun, startStepsPreview, stopStepsPreview, TOOL_TIMINGS, useStepsPreview } from "../../../src/components/steps/stepsPreview";
import { toolSteps, toolsWork } from "../../../src/components/steps/toolsSteps";

const at = (i: number) => TOOL_TIMINGS.slice(0, i).reduce((sum, st) => sum + st.ms, 0);
const install = () => useStepsPreview.getState().install;

describe("steps preview", () => {
  // Tests run without a DOM; the preview only needs window's timers, which the global object has.
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("window", globalThis);
    startStepsPreview();
  });
  afterEach(() => {
    stopStepsPreview();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("plays the install in order, ticking the converter off before the downloader", () => {
    previewQuestRun("tools");
    vi.advanceTimersByTime(at(1) + 500);
    expect(toolsWork(install())?.text).toMatch(/^Getting the video converter, \d+%$/);
    expect(toolSteps(install()).map((s) => s.done)).toEqual([false, false]);

    vi.advanceTimersByTime(at(3) - at(1));
    expect(toolsWork(install())).toEqual({ text: "Unpacking the video converter", sketch: "unpacking" });

    vi.advanceTimersByTime(at(4) - at(3));
    expect(toolSteps(install()).map((s) => s.done)).toEqual([true, false]);
    expect(toolsWork(install())?.text).toMatch(/^Getting the downloader/);

    vi.advanceTimersByTime(at(TOOL_TIMINGS.length) - at(4) + 200);
    expect(install().phase).toBe("done");
    expect(toolSteps(install()).map((s) => s.done)).toEqual([true, true]);
    expect(useStepsPreview.getState().questDone.tools).toBeDefined();
  });

  it("ignores a second press mid-install", () => {
    previewQuestRun("tools");
    vi.advanceTimersByTime(at(2));
    const before = install().fraction;
    previewQuestRun("tools");
    vi.advanceTimersByTime(100);
    expect(install().fraction).toBeGreaterThanOrEqual(before);
    expect(install().phase).toBe("installing");
  });

  it("ticks other quests off at once and forgets them all when stopped", () => {
    previewQuestRun("playlist");
    expect(useStepsPreview.getState().questDone.playlist).toBeDefined();
    stopStepsPreview();
    expect(useStepsPreview.getState()).toMatchObject({ on: false, questDone: {} });
  });
});
