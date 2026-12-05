import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = {
  activeTab: "explorer",
  youtubeSessionStatus: "pending",
  youtubeExplorerProfile: null as null | { avatarUrl: string | null },
  setYoutubeProfileSession: vi.fn((next: { status: string }) => {
    state.youtubeSessionStatus = next.status;
  }),
};
const probe = vi.fn();

vi.mock("@/store/ruforgeStore", () => ({ useRuforgeStore: { getState: () => state } }));
vi.mock("@/lib/youtubeProfileProbeRunner", () => ({
  runExplorerProfileProbe: (...args: unknown[]) => probe(...args),
}));

import { endYoutubeLoginAttempt, startYoutubeLoginAttempt } from "@/lib/youtubeLoginAttempt";

describe("youtubeLoginAttempt", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    state.activeTab = "explorer";
    state.youtubeSessionStatus = "pending";
    state.youtubeExplorerProfile = null;
    probe.mockClear();
    state.setYoutubeProfileSession.mockClear();
  });
  afterEach(() => {
    endYoutubeLoginAttempt();
    vi.useRealTimers();
  });

  it("re-probes while the sign-in is in progress", () => {
    startYoutubeLoginAttempt();
    vi.advanceTimersByTime(5000);
    vi.advanceTimersByTime(5000);
    expect(probe).toHaveBeenCalledTimes(2);
  });

  it("stops once the session shows", () => {
    startYoutubeLoginAttempt();
    state.youtubeSessionStatus = "signed-in";
    state.youtubeExplorerProfile = { avatarUrl: "https://yt3.ggpht.com/a" };
    vi.advanceTimersByTime(5000);
    expect(probe).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(probe).not.toHaveBeenCalled();
  });

  it("falls back to signed-out when the user leaves Explorer", () => {
    startYoutubeLoginAttempt();
    state.activeTab = "library";
    vi.advanceTimersByTime(5000);
    expect(state.youtubeSessionStatus).toBe("signed-out");
    vi.advanceTimersByTime(60_000);
    expect(probe).not.toHaveBeenCalled();
  });

  it("falls back to signed-out at the time cap", () => {
    startYoutubeLoginAttempt();
    vi.advanceTimersByTime(5 * 60_000 + 5000);
    expect(state.youtubeSessionStatus).toBe("signed-out");
  });
});
