import { afterEach, describe, expect, it, vi } from "vitest";
import { missingCssFeatures } from "../../src/lib/webkitFeatureCheck";

afterEach(() => vi.unstubAllGlobals());

describe("missingCssFeatures", () => {
  it("reports nothing when the engine supports both", () => {
    vi.stubGlobal("CSS", { supports: () => true, registerProperty: () => {} });
    expect(missingCssFeatures()).toEqual([]);
  });

  it("reports each missing feature", () => {
    vi.stubGlobal("CSS", { supports: () => false });
    expect(missingCssFeatures()).toEqual(["color-mix()", "@property"]);
  });

  it("reports nothing when CSS is unavailable", () => {
    vi.stubGlobal("CSS", undefined);
    expect(missingCssFeatures()).toEqual([]);
  });
});
