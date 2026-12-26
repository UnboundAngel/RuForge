import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ONBOARDING_STEPS,
  markFreshInstallTipsSeen,
  markOnboardingStepFinished,
  resolveOnboardingSteps,
  onboardingReplayActive,
  setOnboardingReplay,
  showTipsAgain,
} from "../../src/lib/onboardingSteps";
import {
  clearOnboardingDoneSteps,
  readOnboardingDoneSteps,
  readOnboardingLastSeenVersion,
  writeOnboardingLastSeenVersion,
} from "../../src/lib/onboardingStorage";

let store: Record<string, string> = {};
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => {
    store[k] = v;
  },
  removeItem: (k: string) => {
    delete store[k];
  },
});

const ids = (steps: { id: string }[]) => steps.map((s) => s.id);

describe("onboarding step persistence", () => {
  beforeEach(() => {
    store = {};
  });

  it("an upgrade from 0.4.0 offers the 0.5.0 tips and later", () => {
    writeOnboardingLastSeenVersion("0.4.0");
    expect(ids(resolveOnboardingSteps(readOnboardingLastSeenVersion(), false))).toEqual([
      "follow-creators",
      "playlist-import",
      "video-playlists",
    ]);
  });

  it("finishing one 0.5.0 tip keeps the other pending and holds the version marker", () => {
    writeOnboardingLastSeenVersion("0.4.0");
    markOnboardingStepFinished("playlist-import");
    expect(readOnboardingLastSeenVersion()).toBe("0.4.0");
    expect(ids(resolveOnboardingSteps(readOnboardingLastSeenVersion(), false))).toEqual([
      "follow-creators",
      "video-playlists",
    ]);
    markOnboardingStepFinished("follow-creators");
    expect(readOnboardingLastSeenVersion()).toBe("0.5.0");
    expect(ids(resolveOnboardingSteps(readOnboardingLastSeenVersion(), false))).toEqual([
      "video-playlists",
    ]);
    markOnboardingStepFinished("video-playlists");
    expect(readOnboardingLastSeenVersion()).toBe("0.10.0");
    expect(resolveOnboardingSteps(readOnboardingLastSeenVersion(), false)).toEqual([]);
  });

  it("a fresh install advances the marker one finished version at a time", () => {
    markOnboardingStepFinished(ONBOARDING_STEPS[0]!.id);
    expect(readOnboardingLastSeenVersion()).toBe(ONBOARDING_STEPS[0]!.introducedIn);
    markOnboardingStepFinished("follow-creators");
    expect(readOnboardingLastSeenVersion()).toBe(ONBOARDING_STEPS[0]!.introducedIn);
  });

  it("clearing done steps brings every tip back", () => {
    for (const s of ONBOARDING_STEPS) markOnboardingStepFinished(s.id);
    writeOnboardingLastSeenVersion("0.0.0");
    clearOnboardingDoneSteps();
    expect(readOnboardingDoneSteps().size).toBe(0);
    expect(resolveOnboardingSteps(readOnboardingLastSeenVersion(), false)).toHaveLength(
      ONBOARDING_STEPS.length,
    );
  });

  it("a debug replay runs every tip without touching saved progress", () => {
    for (const s of ONBOARDING_STEPS) markOnboardingStepFinished(s.id);
    const before = { ...store };
    const active = () => resolveOnboardingSteps(readOnboardingLastSeenVersion(), onboardingReplayActive());
    setOnboardingReplay(true);
    expect(active()).toHaveLength(ONBOARDING_STEPS.length);
    expect(store).toEqual(before);
    setOnboardingReplay(false);
    expect(active()).toEqual([]);
  });

  it("a single-tour replay plays only that tour, even after a whole-tour replay", () => {
    for (const s of ONBOARDING_STEPS) markOnboardingStepFinished(s.id);
    const active = () => ids(resolveOnboardingSteps("0.0.0", onboardingReplayActive()));
    setOnboardingReplay(true);
    expect(active()).toHaveLength(ONBOARDING_STEPS.length);
    setOnboardingReplay("video-playlists");
    expect(active()).toEqual(["video-playlists"]);
    setOnboardingReplay(true);
    expect(active()).toHaveLength(ONBOARDING_STEPS.length);
    setOnboardingReplay(false);
    expect(active()).toEqual([]);
  });

  it("the new tips wait for their trigger and finish on their own condition", () => {
    const follow = ONBOARDING_STEPS.find((s) => s.id === "follow-creators")!;
    const imp = ONBOARDING_STEPS.find((s) => s.id === "playlist-import")!;
    expect([follow.showWhen, follow.doneWhen]).toEqual(["library-home-ready", "follows-someone"]);
    expect([imp.showWhen, imp.doneWhen]).toEqual(["music-import-ready", "music-playlist-made"]);
  });

  it("a fresh install skips the update-news tours but keeps the first-run tips", () => {
    markFreshInstallTipsSeen();
    expect(ids(resolveOnboardingSteps(null, false))).toEqual([
      "alt-radial",
      "follow-creators",
      "playlist-import",
    ]);
  });

  it("show tips again brings back first-run tips only", () => {
    for (const s of ONBOARDING_STEPS) markOnboardingStepFinished(s.id);
    showTipsAgain();
    expect(ids(resolveOnboardingSteps(readOnboardingLastSeenVersion(), false))).toEqual([
      "alt-radial",
      "follow-creators",
      "playlist-import",
    ]);
  });

  it("the Alt tip teaches the center click without claiming it is the only way", () => {
    const alt = ONBOARDING_STEPS.find((s) => s.id === "alt-radial")!;
    expect(alt.expandedCaption).toBe(
      "Hold Alt to jump anywhere. Click the center to flip between Videos and Music",
    );
  });

  it("tip copy has no em dashes", () => {
    const text = JSON.stringify(ONBOARDING_STEPS);
    expect(text).not.toContain("\u2014");
  });
});
