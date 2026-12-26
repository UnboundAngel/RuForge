import { describe, expect, it, vi } from "vitest";
import { withTimeout } from "../../../src/games/lib/gameSetup";

describe("withTimeout", () => {
  it("passes through a fast result", async () => {
    await expect(withTimeout(Promise.resolve(5), 1000, 0)).resolves.toBe(5);
  });

  it("falls back on rejection", async () => {
    await expect(withTimeout(Promise.reject(new Error("x")), 1000, "fb")).resolves.toBe("fb");
  });

  it("falls back when the call never settles", async () => {
    vi.useFakeTimers();
    try {
      const pending = withTimeout(new Promise<number>(() => {}), 8000, -1);
      await vi.advanceTimersByTimeAsync(8000);
      await expect(pending).resolves.toBe(-1);
    } finally {
      vi.useRealTimers();
    }
  });
});
