import { describe, expect, it } from "vitest";
import { globalPasteUrl, type GlobalUrlPasteContext } from "../../../src/components/downloader/globalUrlPaste";

const LINK = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const onDownloads: GlobalUrlPasteContext = {
  downloadsShowing: true,
  inTextField: false,
  fieldShown: true,
};

describe("globalPasteUrl", () => {
  it("puts a link in the box when focus is somewhere else on Downloads", () => {
    expect(globalPasteUrl(LINK, onDownloads)).toBe(LINK);
  });

  it("pulls the link out of copied text the way the box does", () => {
    expect(globalPasteUrl(`check this ${LINK} lol`, onDownloads)).toBe(LINK);
  });

  it("leaves the paste to a text field that has focus", () => {
    expect(globalPasteUrl(LINK, { ...onDownloads, inTextField: true })).toBeNull();
  });

  it("does nothing when Downloads is closed or covered by a dialog", () => {
    expect(globalPasteUrl(LINK, { ...onDownloads, downloadsShowing: false })).toBeNull();
  });

  it("does nothing when the link box is not on screen", () => {
    expect(globalPasteUrl(LINK, { ...onDownloads, fieldShown: false })).toBeNull();
  });

  it("ignores clipboard text that is not a YouTube link", () => {
    expect(globalPasteUrl("just some notes", onDownloads)).toBeNull();
    expect(globalPasteUrl("https://example.com/video", onDownloads)).toBeNull();
    expect(globalPasteUrl("", onDownloads)).toBeNull();
  });
});
