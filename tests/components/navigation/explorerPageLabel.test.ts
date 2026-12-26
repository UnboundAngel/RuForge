import { describe, expect, it } from "vitest";
import { explorerDownloadTargets, explorerPageLabel, resolveExplorerPasteUrl } from "../../../src/components/navigation/explorerPageLabel";

const ID = "dQw4w9WgXcQ";
const LIST = "PL1234567890abcdef";

describe("explorerDownloadTargets", () => {
  it("offers the video on a watch page and the playlist when one is open", () => {
    expect(explorerDownloadTargets(`https://www.youtube.com/watch?v=${ID}&t=42s`)).toEqual({
      video: `https://www.youtube.com/watch?v=${ID}`,
      playlist: null,
    });
    expect(explorerDownloadTargets(`https://www.youtube.com/watch?v=${ID}&list=${LIST}&index=3`)).toEqual({
      video: `https://www.youtube.com/watch?v=${ID}`,
      playlist: `https://www.youtube.com/playlist?list=${LIST}`,
    });
    expect(explorerDownloadTargets(`https://www.youtube.com/playlist?list=${LIST}`)).toEqual({
      video: null,
      playlist: `https://www.youtube.com/playlist?list=${LIST}`,
    });
  });

  it("offers no playlist for mixes, Liked videos and Watch later", () => {
    for (const list of ["RDdQw4w9WgXcQ", "LL", "LM", "WL"]) {
      expect(explorerDownloadTargets(`https://www.youtube.com/watch?v=${ID}&list=${list}`).playlist).toBeNull();
    }
    expect(explorerDownloadTargets("https://www.youtube.com/playlist?list=WL")).toEqual({ video: null, playlist: null });
  });

  it("offers nothing on Home, search, channels and Shorts", () => {
    const none = { video: null, playlist: null };
    expect(explorerDownloadTargets("https://www.youtube.com/")).toEqual(none);
    expect(explorerDownloadTargets("https://www.youtube.com/results?search_query=lofi")).toEqual(none);
    expect(explorerDownloadTargets("https://www.youtube.com/@CaseOh")).toEqual(none);
    expect(explorerDownloadTargets(`https://www.youtube.com/shorts/${ID}`)).toEqual(none);
  });
});

describe("explorerPageLabel", () => {
  it("names the common YouTube pages", () => {
    expect(explorerPageLabel("https://www.youtube.com/")).toBe("Home");
    expect(explorerPageLabel(`https://www.youtube.com/watch?v=${ID}`)).toBe("Video");
    expect(explorerPageLabel("https://www.youtube.com/results?search_query=lofi+beats")).toBe("Search · lofi beats");
    expect(explorerPageLabel("https://www.youtube.com/@CaseOh")).toBe("Channel");
    expect(explorerPageLabel("https://www.youtube.com/feed/subscriptions")).toBe("Subscriptions");
    expect(explorerPageLabel("not a url")).toBe("YouTube");
  });
});

describe("resolveExplorerPasteUrl", () => {
  it("turns short and watch links into a youtube.com page", () => {
    expect(resolveExplorerPasteUrl(`https://youtu.be/${ID}`)).toBe(`https://www.youtube.com/watch?v=${ID}`);
    expect(resolveExplorerPasteUrl("https://www.youtube.com/playlist?list=PL1234567890abcdef")).toBe(
      "https://www.youtube.com/playlist?list=PL1234567890abcdef",
    );
    expect(resolveExplorerPasteUrl("hello")).toBeNull();
  });
});
