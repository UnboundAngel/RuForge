import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";
import { markFreshInstallTipsSeen } from "@/lib/onboardingSteps";
import { readOnboardingLastSeenVersion } from "@/lib/onboardingStorage";
import { markStarterDone, setWelcomeStop } from "@/lib/starterProgress";
import { toolsMissing, useToolsInstallStore } from "@/store/toolsInstallStore";

const SEEN_KEY = "ruforge-welcome-seen";

function readSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return true;
  }
}

/** A fresh install has never finished an onboarding step, so last-seen is still unset. */
function isFirstRun(): boolean {
  return !readSeen() && readOnboardingLastSeenVersion() === null;
}

/** How long the welcome keeps covering after it closes, so the app has re-rendered under it before the slide. */
const HANDOFF_MS = 160;

/** What the Debugging replay fakes: how the tools download goes, and how the first video goes. */
export type DemoToolsScenario = "clean" | "fails-once" | "fails-twice" | "offline" | "slow";
export type DemoVideoScenario = "ok" | "fails" | "slow";

/**
 * demo: the Debugging replay, whose tools download is faked so a set-up machine still sees every state.
 * replay: Settings > General > Replay the welcome. The real welcome on a set-up machine: the tools stop shows
 * as checked and nothing is reinstalled.
 * covering: `open` with the close held back a beat. What waits on the welcome (onboarding, the shell) mounts
 * under it on `open`, and the welcome only slides off on `covering`, so the slide uncovers a finished app.
 */
type WelcomeState = {
  open: boolean;
  covering: boolean;
  demo: boolean;
  replay: boolean;
  demoTools: DemoToolsScenario;
  demoVideo: DemoVideoScenario;
};

const firstRun = isFirstRun();
export const useWelcomeStore = keepAcrossHmr(import.meta.hot, () => create<WelcomeState>(() => ({
  open: firstRun,
  covering: firstRun,
  demo: false,
  replay: false,
  demoTools: "clean",
  demoVideo: "ok",
})));

let handoff = 0;

/** Launch prompts (tools confirm, codec notice) stay quiet while the welcome owns the screen. */
export function isWelcomeOpen(): boolean {
  return useWelcomeStore.getState().open;
}

function toolsReadyNow(): boolean {
  const status = useToolsInstallStore.getState().status;
  return status != null && !toolsMissing(status);
}

/** Finish or skip: seen is set, the resume point cleared, and a fresh install's update-news tips are retired. */
export function closeWelcome(): void {
  const { demo, replay } = useWelcomeStore.getState();
  if (!demo) {
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      /* ignore quota / private mode */
    }
    setWelcomeStop(null);
    if (!replay) markFreshInstallTipsSeen();
    if (toolsReadyNow()) markStarterDone("tools");
  }
  useWelcomeStore.setState({ open: false, demo: false, replay: false });
  window.clearTimeout(handoff);
  handoff = window.setTimeout(() => {
    requestAnimationFrame(() => {
      if (!useWelcomeStore.getState().open) useWelcomeStore.setState({ covering: false });
    });
  }, HANDOFF_MS);
}

/** Debugging replay; the seen flag is left as is so a restart does not open it again. */
export function openWelcomePreview(demo = false): void {
  window.clearTimeout(handoff);
  useWelcomeStore.setState({ open: true, covering: true, demo, replay: false });
}

/** Settings > General > Replay the welcome: the real welcome, never a reinstall and never a colour reset. */
export function replayWelcome(): void {
  window.clearTimeout(handoff);
  useWelcomeStore.setState({ open: true, covering: true, demo: false, replay: true });
}
