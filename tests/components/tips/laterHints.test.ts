import { beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  const store: Record<string, string> = {};
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => {
      store[k] = v;
    },
    removeItem: (k: string) => {
      delete store[k];
    },
  });
});

import { resetStarterProgressForTest, useStarterProgress } from "@/lib/starterProgress";
import { showBellHint, showDragOutHint, showShortcutsHint } from "../../../src/components/tips/laterHints";
import { useTips } from "../../../src/components/tips/tipStore";

function session(n: number) {
  useStarterProgress.setState({ sessions: n });
}

describe("later hints", () => {
  beforeEach(() => {
    resetStarterProgressForTest();
    useTips.setState({ queue: [] });
  });

  it("stays quiet in the first session", () => {
    session(1);
    expect(showBellHint()).toBe(false);
    expect(useTips.getState().queue).toHaveLength(0);
  });

  it("shows each hint once ever", () => {
    session(5);
    expect(showDragOutHint()).toBe(true);
    useTips.setState({ queue: [] });
    expect(showDragOutHint()).toBe(false);
  });

  it("spends the session's slot in the tip budget", () => {
    session(2);
    expect(showBellHint()).toBe(true);
    useTips.setState({ queue: [] });
    expect(showDragOutHint()).toBe(false);
  });

  it("does not stack on a tip already on screen", () => {
    session(5);
    expect(showBellHint()).toBe(true);
    expect(showDragOutHint()).toBe(false);
  });

  it("waits for session four before the shortcuts page hint", () => {
    session(3);
    expect(showShortcutsHint()).toBe(false);
    session(4);
    expect(showShortcutsHint()).toBe(true);
  });
});
