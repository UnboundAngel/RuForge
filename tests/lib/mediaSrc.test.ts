import { describe, expect, it } from "vitest";
import { localPathFromMediaUrl } from "../../src/lib/mediaSrc";

const TOKEN = "a".repeat(48);

describe("localPathFromMediaUrl", () => {
  it("reads the Windows asset host", () => {
    expect(localPathFromMediaUrl(new URL("http://asset.localhost/C%3A%5Cm%5Ca.mp3"))).toBe("C:\\m\\a.mp3");
  });

  it("reads the Linux loopback server", () => {
    const url = new URL(`http://127.0.0.1:4000/${TOKEN}/${encodeURIComponent("/home/a/b c.mp3")}`);
    expect(localPathFromMediaUrl(url)).toBe("/home/a/b c.mp3");
  });

  it("treats other loopback paths and hosts as streams", () => {
    expect(localPathFromMediaUrl(new URL("http://127.0.0.1:4000/x/y"))).toBeNull();
    expect(localPathFromMediaUrl(new URL("https://rr1.googlevideo.com/videoplayback"))).toBeNull();
  });
});
