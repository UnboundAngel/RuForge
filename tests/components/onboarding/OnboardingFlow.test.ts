import { beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  vi.stubGlobal("localStorage", {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  });
});

import { ONBOARDING_STEPS, setOnboardingReplay } from "@/lib/onboardingSteps";
import {
  ALT_TIP_GRACE_MS,
  beginStarterSession,
  markStarterDone,
  noteWelcomeRanThisSession,
  resetStarterProgressForTest,
} from "@/lib/starterProgress";
import { altGraceRemainingMs, nextOfferableStep } from "../../../src/components/onboarding/onboardingFlowLogic";

const alt = ONBOARDING_STEPS.filter((s) => s.id === "alt-radial");
const follow = ONBOARDING_STEPS.filter((s) => s.id === "follow-creators");

describe("first-session tip gating", () => {
  beforeEach(() => {
    vi.useRealTimers();
    resetStarterProgressForTest();
    beginStarterSession();
  });

  it("holds the Alt tip in session one until a download lands", () => {
    expect(nextOfferableStep(alt)).toBeUndefined();
    markStarterDone("first-download");
    expect(nextOfferableStep(alt)?.id).toBe("alt-radial");
  });

  it("offers the Alt tip once the grace period passes", () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.now());
    resetStarterProgressForTest();
    beginStarterSession();
    expect(altGraceRemainingMs(alt)).toBeGreaterThan(0);
    vi.advanceTimersByTime(ALT_TIP_GRACE_MS + 1);
    expect(altGraceRemainingMs(alt)).toBe(0);
    expect(nextOfferableStep(alt)?.id).toBe("alt-radial");
  });

  it("never offers other tips in session one, and waits on nothing for them", () => {
    markStarterDone("first-download");
    expect(nextOfferableStep(follow)).toBeUndefined();
    expect(altGraceRemainingMs(follow)).toBe(0);
  });

  it("a welcome session only allows the Alt tip", () => {
    noteWelcomeRanThisSession();
    markStarterDone("first-download");
    expect(nextOfferableStep(follow)).toBeUndefined();
    expect(nextOfferableStep(alt)?.id).toBe("alt-radial");
  });

  it("a debug replay skips the first-session budget", () => {
    expect(nextOfferableStep(alt)).toBeUndefined();
    setOnboardingReplay(true);
    expect(nextOfferableStep(alt)?.id).toBe("alt-radial");
    setOnboardingReplay(false);
  });
});
