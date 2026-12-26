import { afterEach, describe, expect, it, vi } from "vitest";
import { explorerUserAgentOption } from "../../src/lib/explorerUserAgent";

const WINDOWS_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

afterEach(() => vi.unstubAllGlobals());

describe("explorerUserAgentOption", () => {
  it("keeps the Windows Chrome string off Linux", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" });
    expect(explorerUserAgentOption()).toEqual({ userAgent: WINDOWS_UA });
  });

  it("omits the override on Linux", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15" });
    expect(explorerUserAgentOption()).toEqual({});
  });
});
