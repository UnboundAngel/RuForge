import { beforeEach, describe, expect, it, vi } from "vitest";
import updater from "../../updater.json";
import { version } from "../../package.json";

const lastShown = vi.hoisted(() => ({ value: null as unknown }));

vi.mock("@/updatePostInstall", async (importActual) => ({
  ...(await importActual<typeof import("@/updatePostInstall")>()),
  readLastWhatsNew: () => lastShown.value,
}));

const { whatsNewToShow } = await import("../../src/lib/releaseNotes");

describe("whatsNewToShow", () => {
  beforeEach(() => {
    lastShown.value = null;
  });

  it("fills in this build's cards when the old updater saved the notes without them", () => {
    if (updater.version !== version) return;
    lastShown.value = { version, notes: "# What's new", additions: [{ text: "a" }] };
    const shown = whatsNewToShow();
    expect(shown?.notes).toBe("# What's new");
    expect(shown?.groups?.length).toBe(JSON.parse(updater.notes).groups.length);
  });

  it("keeps saved cards as they are", () => {
    const groups = [{ headline: "Saved", tag: "look" as const, additions: ["a"], fixes: [] }];
    lastShown.value = { version, notes: "", groups };
    expect(whatsNewToShow()?.groups).toBe(groups);
  });
});
