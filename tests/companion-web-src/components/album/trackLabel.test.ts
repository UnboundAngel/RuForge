import { describe, expect, it } from "vitest";
import { trackLabel } from "../../../../src-tauri/companion-web-src/components/album/trackLabel";
import type { CompanionItem } from "../../../../src-tauri/companion-web-src/types";

const item = (title: string, artist: string | null): CompanionItem => ({ id: title, title, artist, hasThumb: false, playable: true });

describe("trackLabel", () => {
  it("drops the album artist prefix and its credit", () => {
    expect(trackLabel(item("Pop Smoke - Got It On Me (Official)", "POP SMOKE"), "POP SMOKE")).toEqual({ title: "Got It On Me", credit: null });
  });

  it("matches a channel name to the short artist", () => {
    expect(trackLabel(item("NF - MOTTO", "NFrealmusic"), "NFrealmusic")).toEqual({ title: "MOTTO", credit: null });
  });

  it("keeps the extra names as the credit", () => {
    expect(trackLabel(item("Lil Baby & Lil Durk - Voice of the Heroes", "Lil Baby Official"), "Lil Baby Official")).toEqual({
      title: "Voice of the Heroes",
      credit: "Lil Baby & Lil Durk",
    });
  });

  it("drops an artist suffix", () => {
    expect(trackLabel(item("By Myself - Linkin Park (Hybrid Theory)", "Linkin Park"), "Linkin Park").title).toBe("By Myself");
  });

  it("credits featured artists and leaves unrelated prefixes alone", () => {
    expect(trackLabel(item("Rich Gangsta (feat. Tee Grizzley)", "King Von, Tee Grizzley"), "King Von").credit).toBe("King Von, Tee Grizzley");
    expect(trackLabel(item("Ski Mask The Slump God - Faucet Failure", "Lyrical Lemonade"), "Lyrical Lemonade")).toEqual({
      title: "Ski Mask The Slump God - Faucet Failure",
      credit: null,
    });
  });

  it("always credits on lists with no owner", () => {
    expect(trackLabel(item("Pop Smoke - Spoiled", "POP SMOKE"), null)).toEqual({ title: "Spoiled", credit: "POP SMOKE" });
  });
});
