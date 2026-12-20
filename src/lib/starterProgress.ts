import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";

/**
 * Shared first-week progress: starter quests, the tip budget for the first sessions, the Music chapter and
 * one-shot hints. localStorage like the rest of onboarding (welcome seen, onboarding steps), so one reset path
 * clears the whole first-run story.
 */

export type StarterQuestId = "tools" | "first-download" | "music-listen" | "playlist";

export const STARTER_QUESTS: readonly StarterQuestId[] = ["tools", "first-download", "music-listen", "playlist"];

export type MusicChapterState = "new" | "dismissed" | "done";

export type StarterProgress = {
  /** Quest id to the time it completed. */
  done: Partial<Record<StarterQuestId, number>>;
  /** App launches counted by `beginStarterSession`; upgraders start at UPGRADER_SESSIONS. */
  sessions: number;
  /** Session indexes in which an island tip or hint was shown. */
  tipSessions: number[];
  questLogDismissed: boolean;
  musicChapter: MusicChapterState;
  musicVisits: number;
  /** The corner "Quest: download anything" card left behind when the welcome collapses. */
  cornerQuest: boolean;
  /** Welcome stop to resume at after a quit mid-welcome; null when there is nothing to resume. */
  welcomeStop: number | null;
  /** Later hints (bell, drag-out, shortcuts, games-rank) already shown. */
  hintsSeen: string[];
};

const KEY = "ruforge-starter-progress";

/** The tip budget covers the first three sessions only; an upgrader is past it. */
const BUDGET_SESSIONS = 3;
const UPGRADER_SESSIONS = BUDGET_SESSIONS + 1;
/** The Alt tip may show in session one after this long even without a download. */
export const ALT_TIP_GRACE_MS = 2 * 60_000;

function blank(): StarterProgress {
  return {
    done: {},
    sessions: 0,
    tipSessions: [],
    questLogDismissed: false,
    musicChapter: "new",
    musicVisits: 0,
    cornerQuest: false,
    welcomeStop: null,
    hintsSeen: [],
  };
}

function read(): StarterProgress | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StarterProgress>;
    return { ...blank(), ...parsed };
  } catch {
    return null;
  }
}

function write(state: StarterProgress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* ignore quota / private mode */
  }
}

export const useStarterProgress = keepAcrossHmr(import.meta.hot, () => create<StarterProgress>(() => read() ?? blank()));

function patch(update: (s: StarterProgress) => Partial<StarterProgress>): void {
  useStarterProgress.setState((s) => update(s));
  write(useStarterProgress.getState());
}

let sessionStartedAt = Date.now();
let sessionBegun = false;
let welcomeRan = false;
let altCelebratedAt = 0;

function readsAsUpgrader(): boolean {
  try {
    return (
      localStorage.getItem("ruforge-welcome-seen") === "1" ||
      localStorage.getItem("ruforge-onboarding-last-seen-version") !== null
    );
  } catch {
    return false;
  }
}

/** Once per app launch, before anything asks for the tip budget. */
export function beginStarterSession(): void {
  if (sessionBegun) return;
  sessionBegun = true;
  sessionStartedAt = Date.now();
  const stored = read();
  const base = stored ?? { ...blank(), sessions: readsAsUpgrader() ? UPGRADER_SESSIONS - 1 : 0 };
  useStarterProgress.setState({ ...base, sessions: base.sessions + 1 });
  write(useStarterProgress.getState());
}

/** 1-based index of this launch. */
export function currentSessionIndex(): number {
  return Math.max(1, useStarterProgress.getState().sessions);
}

export function msSinceSessionStart(): number {
  return Date.now() - sessionStartedAt;
}

export function isStarterDone(id: StarterQuestId): boolean {
  return useStarterProgress.getState().done[id] !== undefined;
}

export function markStarterDone(id: StarterQuestId): void {
  if (isStarterDone(id)) return;
  patch((s) => ({ done: { ...s.done, [id]: Date.now() } }));
}

/** The welcome ran in this launch: no tools popup and no island tips on top of what it taught. */
export function noteWelcomeRanThisSession(): void {
  welcomeRan = true;
}

export function welcomeRanThisSession(): boolean {
  return welcomeRan;
}

/**
 * The first-session diet: only the Alt tip, and only once the first download is in or a couple of minutes
 * have passed. Sessions one to three show at most one tip or hint each.
 */
export function islandTipAllowed(stepId: string): boolean {
  const s = useStarterProgress.getState();
  const session = currentSessionIndex();
  if (session > BUDGET_SESSIONS) return true;
  if (s.tipSessions.includes(session)) return false;
  if (session === 1) {
    return stepId === "alt-radial" && (isStarterDone("first-download") || msSinceSessionStart() >= ALT_TIP_GRACE_MS);
  }
  return true;
}

export function noteIslandTipShown(): void {
  const session = currentSessionIndex();
  if (session > BUDGET_SESSIONS) return;
  patch((s) => (s.tipSessions.includes(session) ? {} : { tipSessions: [...s.tipSessions, session] }));
}

function hintSeen(id: string): boolean {
  return useStarterProgress.getState().hintsSeen.includes(id);
}

/** A later hint may show when it is new and the budget has room; showing it spends the session's slot. */
export function hintAllowed(id: string): boolean {
  if (hintSeen(id)) return false;
  const session = currentSessionIndex();
  if (session === 1) return false;
  if (session > BUDGET_SESSIONS) return true;
  return !useStarterProgress.getState().tipSessions.includes(session);
}

export function noteHintSeen(id: string): void {
  if (hintSeen(id)) return;
  patch((s) => ({ hintsSeen: [...s.hintsSeen, id] }));
  noteIslandTipShown();
}

export function setCornerQuest(on: boolean): void {
  if (useStarterProgress.getState().cornerQuest === on) return;
  patch(() => ({ cornerQuest: on }));
}

export function setWelcomeStop(stop: number | null): void {
  if (useStarterProgress.getState().welcomeStop === stop) return;
  patch(() => ({ welcomeStop: stop }));
}

export function noteMusicVisit(): void {
  patch((s) => ({ musicVisits: s.musicVisits + 1 }));
}

export function setMusicChapter(state: MusicChapterState): void {
  if (useStarterProgress.getState().musicChapter === state) return;
  patch(() => ({ musicChapter: state }));
}

export function dismissQuestLog(): void {
  patch(() => ({ questLogDismissed: true }));
}

/** Settings > General > Show tips again: brings back the quest log, the Music chapter and the later hints. */
export function restoreStarterTips(): void {
  patch((s) => ({
    questLogDismissed: false,
    musicChapter: s.musicChapter === "done" ? "done" : "new",
    hintsSeen: [],
  }));
}

/** The Alt tip's celebration just played; Music chapter 2 waits for it before drawing in. */
export function noteAltTipCelebrated(): void {
  altCelebratedAt = Date.now();
}

export function altTipCelebratedAt(): number {
  return altCelebratedAt;
}

/** Test-only: forget everything, including the per-launch flags. */
export function resetStarterProgressForTest(): void {
  sessionBegun = false;
  welcomeRan = false;
  altCelebratedAt = 0;
  sessionStartedAt = Date.now();
  useStarterProgress.setState(blank());
}
