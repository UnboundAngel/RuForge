import { describe, expect, it, vi } from "vitest";
import { applyReplaceBeforeDownload } from "../src/replaceLibraryDownload";

vi.mock("../src/store/ruforgeStore", () => ({
  useRuforgeStore: { getState: () => ({ entries: [] }) },
}));
vi.mock("../src/duplicateDownload", () => ({
  findLibraryDuplicate: () => ({ file: { path: "/media/usb/clip.mkv" } }),
}));
vi.mock("../src/releasePlaybackBeforeDelete", () => ({ releasePlaybackBeforeDelete: vi.fn() }));
vi.mock("../src/cleanupCandidates", () => ({ clearPlaybackStateForDeletedPaths: vi.fn() }));
vi.mock("../src/playback/loudness/loudnessProfiles", () => ({ forgetLoudnessProfiles: vi.fn() }));
vi.mock("../src/deleteMedia", () => ({
  deleteMediaAtPath: vi.fn(() =>
    Promise.reject(
      "NO_TRASH: /media/usb/clip.mkv: this drive has no trash RuForge can use, so the file was not deleted (/media/usb/.Trash-1000: Permission denied (os error 13))",
    ),
  ),
}));

describe("applyReplaceBeforeDownload", () => {
  it("shows the shared no-trash wording instead of the raw Rust error", async () => {
    await expect(applyReplaceBeforeDownload("https://youtu.be/x", "replace")).resolves.toEqual({
      ok: false,
      reason: "This drive has no trash RuForge can use, so the existing file stayed on disk.",
    });
  });
});
