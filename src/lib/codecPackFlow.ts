import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";
import { refreshToolsStatus } from "@/lib/toolsInstallFlow";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useToolsInstallStore } from "@/store/toolsInstallStore";

const POLL_MS = 2000;
const IDLE_MS = 1100;
const CREEP_MS = 900;

const MISSING_CODEC_MESSAGE = "Some audio and video formats need a codec pack.";

type CodecSheetState = { open: boolean };
export const useCodecSheetStore = keepAcrossHmr(import.meta.hot, () => create<CodecSheetState>(() => ({ open: false })));

let failedMedia: HTMLMediaElement | null = null;
let offering = false;
let working = false;
let pollTimer: number | undefined;
let creepTimer: number | undefined;
let noticeId: number | null = null;

const notify = (...args: Parameters<ReturnType<typeof useRuforgeStore.getState>["notify"]>) =>
  useRuforgeStore.getState().notify(...args);

function setRing(phase: "installing" | "done" | "error", fraction: number): void {
  useToolsInstallStore.setState({ phase, kind: "download", tool: "codec", step: "downloading", fraction, error: null });
}

function stopWork(): void {
  window.clearInterval(pollTimer);
  window.clearInterval(creepTimer);
  if (noticeId !== null) useRuforgeStore.getState().dismissNotification(noticeId);
  noticeId = null;
  working = false;
}

/** The package manager reports no percentage, so the ring creeps toward full and finishes on the real result. */
function startWork(message: string, poll: boolean): void {
  stopWork();
  working = true;
  setRing("installing", 0.08);
  noticeId = notify(message, "progress");
  creepTimer = window.setInterval(() => {
    const f = useToolsInstallStore.getState().fraction;
    setRing("installing", f + (0.9 - f) * 0.08);
  }, CREEP_MS);
  if (poll) pollTimer = window.setInterval(() => void checkInstalled(), POLL_MS);
}

async function checkInstalled(): Promise<void> {
  const status = await refreshToolsStatus();
  if (status?.codecPack?.installed) finishInstall();
}

function finishInstall(): void {
  if (!working) return;
  stopWork();
  useCodecSheetStore.setState({ open: false });
  setRing("done", 1);
  window.setTimeout(() => {
    if (useToolsInstallStore.getState().tool === "codec") useToolsInstallStore.setState({ phase: "idle", tool: null, fraction: 0 });
  }, IDLE_MS);
  notify("Codec pack installed.");
  retryFailedMedia();
}

function failInstall(message: string): void {
  stopWork();
  setRing("error", 0);
  useToolsInstallStore.setState({ error: message });
  notify(message, "error", { label: "Use terminal", run: () => void installCodecPack("terminal") });
}

/** After install the same element reloads; GStreamer may not see the new plugin until the app restarts. */
function retryFailedMedia(): void {
  const el = failedMedia;
  failedMedia = null;
  if (!el?.isConnected) return;
  const wasPlaying = !el.paused || el.autoplay;
  el.load();
  if (wasPlaying) void el.play().catch(() => undefined);
}

/** Rust's code for pkexec finding no polkit agent: no password prompt can open on this desktop. */
const NO_POLKIT_AGENT = "no_polkit_agent";

/** Called by the Rust progress event for the pkexec route. */
export function applyCodecPackProgress(p: { phase: string; error: string | null }): void {
  if (p.phase === "done") {
    void checkInstalled().then(() => finishInstall());
    return;
  }
  if (p.phase !== "error") return;
  if (p.error === NO_POLKIT_AGENT) {
    stopWork();
    void installCodecPack("terminal", "Your desktop has no password popup, so the install opened in a terminal. Type your password there.");
    return;
  }
  failInstall(p.error ?? "The codec pack install failed.");
}

export type CodecRoute = "auto" | "terminal";

const TERMINAL_MESSAGE = "Enter your password in the terminal window to install the codec pack.";

/** Runs the install on the best route: pkexec, then a terminal window, then the numbered-step sheet. */
export async function installCodecPack(route: CodecRoute = "auto", terminalMessage = TERMINAL_MESSAGE): Promise<void> {
  if (working) return;
  const status = (await refreshToolsStatus())?.codecPack;
  if (!status || status.installed) return;

  if (route === "auto" && status.canAutoInstall) {
    startWork("Installing the codec pack. Approve the password prompt.", false);
    try {
      await invoke("install_codec_pack");
      return;
    } catch {
      // pkexec could not start: fall through to the terminal route.
    }
  }
  if (status.terminalAvailable) {
    try {
      await invoke("install_codec_pack_in_terminal");
      startWork(terminalMessage, true);
      return;
    } catch {
      // No window could be opened: show the manual steps.
    }
  }
  stopWork();
  useCodecSheetStore.setState({ open: true });
  startWork("Waiting for the codec pack to be installed.", true);
}

/** Notice with an Install button; the failed element is retried once the pack is in. */
export async function offerCodecPack(el?: HTMLMediaElement): Promise<void> {
  if (el) failedMedia = el;
  if (offering || working) return;
  const status = (await refreshToolsStatus())?.codecPack;
  if (!status || status.installed) return;
  offering = true;
  window.setTimeout(() => (offering = false), 8000);
  notify(MISSING_CODEC_MESSAGE, "warning", { label: "Install", run: () => void installCodecPack() });
}

export function closeCodecSheet(): void {
  useCodecSheetStore.setState({ open: false });
  stopWork();
  useToolsInstallStore.setState({ phase: "idle", tool: null, fraction: 0 });
}
