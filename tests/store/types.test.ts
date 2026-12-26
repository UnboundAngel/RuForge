import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, loadMergedSettings } from "../../src/store/types";

let store: Record<string, string> = {};
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => { store[k] = v; },
  removeItem: (k: string) => { delete store[k]; },
  clear: () => { store = {}; },
});

describe("showExportInTitlebar", () => {
  beforeEach(() => {
    store = {};
  });

  it("defaults to hidden", () => {
    expect(DEFAULT_SETTINGS.showExportInTitlebar).toBe(false);
    expect(loadMergedSettings().showExportInTitlebar).toBe(false);
  });

  it("stays hidden for saved settings from before the toggle existed", () => {
    store["ruforge-settings"] = JSON.stringify({ accentColor: "#EDCF9B" });
    expect(loadMergedSettings().showExportInTitlebar).toBe(false);
  });

  it("keeps an explicit opt-in", () => {
    store["ruforge-settings"] = JSON.stringify({ showExportInTitlebar: true });
    expect(loadMergedSettings().showExportInTitlebar).toBe(true);
  });
});

describe("browserContext", () => {
  beforeEach(() => {
    store = {};
  });

  it("moves saved Edge and Brave choices to Internal", () => {
    store["ruforge-settings"] = JSON.stringify({ browserContext: "edge" });
    expect(loadMergedSettings().browserContext).toBe("ruforge");
    store["ruforge-settings"] = JSON.stringify({ browserContext: "brave" });
    expect(loadMergedSettings().browserContext).toBe("ruforge");
  });

  it("keeps Edge and Brave on Linux, and a saved chrome still means none", () => {
    const realNavigator = globalThis.navigator;
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (X11; Linux x86_64)" });
    try {
      for (const browser of ["edge", "brave", "google-chrome", "librewolf"]) {
        store["ruforge-settings"] = JSON.stringify({ browserContext: browser });
        expect(loadMergedSettings().browserContext).toBe(browser);
      }
      store["ruforge-settings"] = JSON.stringify({ browserContext: "chrome" });
      expect(loadMergedSettings().browserContext).toBe("");
    } finally {
      vi.stubGlobal("navigator", realNavigator);
    }
  });

  it("keeps Firefox, Zen and a picked cookies file", () => {
    store["ruforge-settings"] = JSON.stringify({ browserContext: "firefox" });
    expect(loadMergedSettings().browserContext).toBe("firefox");
    store["ruforge-settings"] = JSON.stringify({ browserContext: "zen" });
    expect(loadMergedSettings().browserContext).toBe("zen");
    store["ruforge-settings"] = JSON.stringify({ browserContext: "custom" });
    expect(loadMergedSettings().browserContext).toBe("custom");
  });
});

describe("equalizerProfiles", () => {
  beforeEach(() => {
    store = {};
  });

  it("carries a 0.12.0 equalizer into both modes", () => {
    const old = { enabled: true, preset: "bass-booster", custom: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], level: 2 };
    store["ruforge-settings"] = JSON.stringify({ equalizer: old });
    const { equalizerProfiles } = loadMergedSettings();
    expect(equalizerProfiles.videos).toMatchObject({ enabled: true, preset: "bass-booster", level: 2 });
    expect(equalizerProfiles.music).toEqual(equalizerProfiles.videos);
  });

  it("prefers saved profiles over the old key", () => {
    const vocal = { enabled: true, preset: "vocal-booster", level: 1 };
    store["ruforge-settings"] = JSON.stringify({
      equalizer: { enabled: true, preset: "rock" },
      equalizerProfiles: { videos: vocal, music: { enabled: true, preset: "bass-booster", level: 2 } },
    });
    const { equalizerProfiles } = loadMergedSettings();
    expect(equalizerProfiles.videos).toMatchObject(vocal);
    expect(equalizerProfiles.music).toMatchObject({ preset: "bass-booster", level: 2 });
  });
});
