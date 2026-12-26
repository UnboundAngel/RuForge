import { describe, expect, it, vi } from "vitest";

vi.mock("@/store/ruforgeStore", () => ({ useRuforgeStore: { getState: () => ({}) } }));

import { checkIntervalLabel, CHECK_INTERVAL_OPTIONS } from "../../src/watchlist/watchlistSettings";

describe("check interval labels", () => {
  it("uses the preset label for every preset", () => {
    for (const o of CHECK_INTERVAL_OPTIONS) {
      expect(checkIntervalLabel(o.minutes)).toBe(o.label);
    }
  });

  it("labels values outside the presets", () => {
    expect(checkIntervalLabel(120)).toBe("Every 2 hours");
    expect(checkIntervalLabel(45)).toBe("Every 45 minutes");
  });
});
