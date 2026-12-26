import { describe, expect, it } from "vitest";
import { legProgress } from "../../../src/components/welcome/welcomeSetupState";
import { toolsFailureView } from "../../../src/components/welcome/welcomeToolsFailure";

describe("tools failure copy", () => {
  it("says offline plainly and keeps Later on the first failure", () => {
    const v = toolsFailureView("dns error", 1, true);
    expect(v.text).toBe("You're offline. Connect and try again");
    expect(v.laterLabel).toBe("Later");
    expect(v.details).toBe("dns error");
  });

  it("names the way back in the same line and offers Skip for now after two failures", () => {
    const v = toolsFailureView("blocked", 2, false);
    expect(v.text).toBe("Still blocked. Download can grab them anytime later");
    expect(v.laterLabel).toBe("Skip for now");
    expect(toolsFailureView("dns", 3, true).text).toContain("Still offline");
  });
});

describe("leg progress", () => {
  const working = (percent: number) => ({ kind: "working", percent, name: "x", stage: "downloading" }) as const;

  it("is the tools alone without a codec pack", () => {
    expect(legProgress(working(50), null, false)).toBe(0.5);
  });

  it("gives the codec pack the last 30% of the leg", () => {
    expect(legProgress({ kind: "ready" }, working(0), true)).toBeCloseTo(0.7);
    expect(legProgress({ kind: "ready" }, working(50), true)).toBeCloseTo(0.85);
    expect(legProgress({ kind: "ready" }, { kind: "ready" }, true)).toBe(1);
  });
});
