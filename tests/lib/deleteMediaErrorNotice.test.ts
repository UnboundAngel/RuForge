import { describe, expect, it } from "vitest";
import { deleteMediaErrorNotice, isNoTrashError } from "../../src/lib/deleteMediaErrorNotice";

describe("deleteMediaErrorNotice", () => {
  it("explains a drive without a usable trash as a warning", () => {
    const notice = deleteMediaErrorNotice(
      "NO_TRASH: /media/usb/clip.mkv: this drive has no trash RuForge can use, so the file was not deleted (/media/usb/.Trash-1000: Permission denied (os error 13))",
      "video",
    );
    expect(notice).toEqual({
      message: "This drive has no trash RuForge can use, so the video stayed on disk.",
      type: "warning",
    });
  });

  it("keeps the in-use mapping for Windows sharing violations", () => {
    for (const raw of [
      "C:\\v\\clip.mkv: file is still on disk after trash (being used by another process)",
      new Error("The process cannot access the file (os error 32)"),
    ]) {
      expect(deleteMediaErrorNotice(raw, "song")).toEqual({
        message: "This file is still in use. Close the player, wait a moment, then try again.",
        type: "warning",
      });
    }
  });

  it("falls back to a generic error", () => {
    expect(deleteMediaErrorNotice("/m/clip.mkv: boom", "song")).toEqual({
      message: "Failed to delete song.",
      type: "error",
    });
  });

  it("detects the no-trash code on strings and Errors only at the start", () => {
    expect(isNoTrashError("NO_TRASH: /m/a.mkv: x")).toBe(true);
    expect(isNoTrashError(new Error("NO_TRASH: /m/a.mkv: x"))).toBe(true);
    expect(isNoTrashError("/m/NO_TRASH: a.mkv: boom")).toBe(false);
  });
});
