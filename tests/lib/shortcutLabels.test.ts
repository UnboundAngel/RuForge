import { afterEach, describe, expect, it, vi } from "vitest";
import { dragMoveKey, dragMoveKeyLabel } from "../../src/lib/shortcutLabels";

afterEach(() => vi.unstubAllGlobals());

describe("dragMoveKey", () => {
  it("is Alt on Windows", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", platform: "Win32" });
    expect(dragMoveKey()).toBe("Alt");
    expect(dragMoveKeyLabel()).toBe("Alt");
  });

  it("is Shift on Linux, where window managers take Alt+drag", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (X11; Linux x86_64)", platform: "Linux x86_64" });
    expect(dragMoveKey()).toBe("Shift");
    expect(dragMoveKeyLabel()).toBe("Shift");
  });
});
