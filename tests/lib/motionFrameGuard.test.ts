import { describe, expect, it, vi } from "vitest";
import { frameData, frameSteps } from "motion/react";
import { installMotionFrameGuard } from "../../src/lib/motionFrameGuard";

describe("installMotionFrameGuard", () => {
  it("keeps the frame loop running after a callback throws", () => {
    installMotionFrameGuard();
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const step = frameSteps.update;

    step.schedule(() => {
      throw new Error("boom");
    });
    step.process(frameData);

    const later = vi.fn();
    step.schedule(later);
    step.process(frameData);

    expect(later).toHaveBeenCalledTimes(1);
    expect(err).toHaveBeenCalledTimes(1);
    err.mockRestore();
  });

  it("cancels a scheduled callback by its original reference", () => {
    installMotionFrameGuard();
    const step = frameSteps.postRender;
    const cb = vi.fn();
    step.schedule(cb);
    step.cancel(cb);
    step.process(frameData);
    expect(cb).not.toHaveBeenCalled();
  });

  it("de-duplicates the same callback within a frame and is safe to install twice", () => {
    installMotionFrameGuard();
    installMotionFrameGuard();
    const step = frameSteps.preRender;
    const cb = vi.fn();
    step.schedule(cb);
    step.schedule(cb);
    step.process(frameData);
    expect(cb).toHaveBeenCalledTimes(1);
  });
});
