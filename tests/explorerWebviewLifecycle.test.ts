import { afterEach, describe, expect, it, vi } from "vitest";
import { explorerSurfaceLabel } from "../src/explorerWebviewLifecycle";

afterEach(() => vi.unstubAllGlobals());

describe("explorerSurfaceLabel", () => {
  it("is the in-window child on Windows", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" });
    expect(explorerSurfaceLabel()).toBe("explorer-view");
  });

  it("is the Rust surface window on Linux", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15" });
    expect(explorerSurfaceLabel()).toBe("explorer-surface");
  });
});
