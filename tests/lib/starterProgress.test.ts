import { beforeEach, describe, expect, it, vi } from "vitest";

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

const {
  ALT_TIP_GRACE_MS,
  beginStarterSession,
  currentSessionIndex,
  hintAllowed,
  islandTipAllowed,
  markStarterDone,
  noteHintSeen,
  noteIslandTipShown,
  resetStarterProgressForTest,
  restoreStarterTips,
  setMusicChapter,
  useStarterProgress,
} = await import("../../src/lib/starterProgress");

beforeEach(() => {
  store = {};
  vi.useRealTimers();
  resetStarterProgressForTest();
});

describe("starter tip budget", () => {
  it("allows only the Alt tip in session one, after the first download", () => {
    beginStarterSession();
    expect(currentSessionIndex()).toBe(1);
    expect(islandTipAllowed("alt-radial")).toBe(false);
    expect(islandTipAllowed("discord-presence")).toBe(false);
    markStarterDone("first-download");
    expect(islandTipAllowed("alt-radial")).toBe(true);
    expect(islandTipAllowed("discord-presence")).toBe(false);
  });

  it("lets the Alt tip through after the grace period without a download", () => {
    vi.useFakeTimers();
    beginStarterSession();
    vi.advanceTimersByTime(ALT_TIP_GRACE_MS);
    expect(islandTipAllowed("alt-radial")).toBe(true);
  });

  it("shows at most one tip per session for the first three sessions", () => {
    store["ruforge-starter-progress"] = JSON.stringify({ sessions: 1 });
    beginStarterSession();
    expect(currentSessionIndex()).toBe(2);
    expect(islandTipAllowed("playlist-import")).toBe(true);
    noteIslandTipShown();
    expect(islandTipAllowed("playlist-import")).toBe(false);
    expect(hintAllowed("bell")).toBe(false);
  });

  it("starts upgraders past the budget", () => {
    store["ruforge-welcome-seen"] = "1";
    beginStarterSession();
    expect(currentSessionIndex()).toBe(4);
    noteIslandTipShown();
    expect(islandTipAllowed("discord-presence")).toBe(true);
  });

  it("never repeats a hint, and Show tips again brings hints and the Music chapter back", () => {
    store["ruforge-starter-progress"] = JSON.stringify({ sessions: 5 });
    beginStarterSession();
    expect(hintAllowed("bell")).toBe(true);
    noteHintSeen("bell");
    expect(hintAllowed("bell")).toBe(false);
    setMusicChapter("dismissed");
    restoreStarterTips();
    expect(hintAllowed("bell")).toBe(true);
    expect(useStarterProgress.getState().musicChapter).toBe("new");
  });
});
