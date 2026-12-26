import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const check = vi.fn();
const isLinux = vi.fn(() => true);

vi.mock("@tauri-apps/api/app", () => ({ getVersion: async () => "0.20.0" }));
vi.mock("@tauri-apps/plugin-updater", () => ({ check: () => check() }));
vi.mock("../src/lib/storeInstall", () => ({ isStoreInstall: async () => false }));
vi.mock("../src/platformPaths", () => ({ isLinuxPlatform: () => isLinux() }));
vi.mock("../src/updatePostInstall", () => ({ teaserNotesFromUpdaterBody: (b: string) => b }));

const { runUpdateCheck } = await import("../src/updaterCheck");

const TARGETS_NOT_FOUND =
  'None of the fallback platforms `["linux-x86_64-appimage", "linux-x86_64"]` were found in the response `platforms` object';
const TARGET_NOT_FOUND = "the platform `linux-x86_64-deb` was not found in the response `platforms` object";

describe("runUpdateCheck", () => {
  beforeEach(() => {
    vi.stubEnv("DEV", false);
    check.mockReset();
    isLinux.mockReturnValue(true);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reports up to date on Linux when the release has no Linux entry", async () => {
    check.mockRejectedValue(TARGETS_NOT_FOUND);
    expect(await runUpdateCheck()).toEqual({ kind: "up-to-date", note: "You're up to date (v0.20.0)." });
    check.mockRejectedValue(new Error(TARGET_NOT_FOUND));
    expect((await runUpdateCheck()).kind).toBe("up-to-date");
  });

  it("keeps the error off Linux", async () => {
    isLinux.mockReturnValue(false);
    check.mockRejectedValue(TARGETS_NOT_FOUND);
    expect(await runUpdateCheck()).toEqual({ kind: "error", message: TARGETS_NOT_FOUND });
  });

  it("keeps other errors on Linux", async () => {
    check.mockRejectedValue("error sending request");
    expect(await runUpdateCheck()).toEqual({ kind: "error", message: "error sending request" });
  });
});
