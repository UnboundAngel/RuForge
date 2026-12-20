import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";

import type { StarterProgress, StarterQuestId } from "@/lib/starterProgress";
import type { ToolsStatus } from "@/store/toolsInstallStore";
import type { InstallView } from "./toolsSteps";

type Stage = { tool: InstallView["tool"]; step: InstallView["step"]; ms: number; to: number };

const MB = 1024 * 1024;
/** Archive sizes the real install reports: the ffmpeg build and yt-dlp's estimate, about 94 MB together. */
const CONVERTER_MB = 54;
const DOWNLOADER_MB = 40;
const SPLIT = CONVERTER_MB / (CONVERTER_MB + DOWNLOADER_MB);

/**
 * Guessed timings for a first install on a mid-range PC on a ~50 Mbit/s line (about 6 MB/s). `to` is the overall
 * fraction at the end of the stage, byte-weighted like the real reporter, so the percent holds still while checking
 * and unpacking. A real run measured 41 MB of yt-dlp in about 60 s on a slow moment, so the real thing can be much
 * slower than this.
 */
export const TOOL_TIMINGS: readonly Stage[] = [
  // Fetching the manifest that says which ffmpeg build to get.
  { tool: null, step: "downloading", ms: 800, to: 0 },
  { tool: "ffmpeg", step: "downloading", ms: 9000, to: SPLIT },
  // SHA-256 over the archive.
  { tool: "ffmpeg", step: "verifying", ms: 600, to: SPLIT },
  // Pulling ffmpeg and ffprobe, about 285 MB of binaries, out of the archive.
  { tool: "ffmpeg", step: "extracting", ms: 3500, to: SPLIT },
  { tool: "yt-dlp", step: "downloading", ms: 6500, to: 1 },
  // Checksum plus a first `--version` run, which unpacks the bundled Python.
  { tool: "yt-dlp", step: "verifying", ms: 1500, to: 1 },
];

/** Same hold as the real install's finished ring, so the last check writes in before the setup screen leaves. */
const DONE_HOLD_MS = 1100;
const TICK_MS = 100;

function status(converter: boolean, downloader: boolean): ToolsStatus {
  return {
    ffmpeg: converter,
    ffprobe: converter,
    ytdlp: downloader,
    installing: false,
    downloadBytes: (CONVERTER_MB + DOWNLOADER_MB) * MB,
    codecPack: null,
  };
}

const FRESH: InstallView = {
  phase: "idle",
  kind: "download",
  tool: null,
  step: "downloading",
  fraction: 0,
  status: status(false, false),
};

type StepsPreview = {
  on: boolean;
  install: InstallView;
  questDone: StarterProgress["done"];
};

/**
 * Debugging only: a fresh install's steps, in the Download tab's setup screen and the Getting started menu, played
 * with the guessed timings above. It stands in for the real state while on and writes nothing real: no download,
 * no quest progress, no tools status.
 */
export const useStepsPreview = keepAcrossHmr(import.meta.hot, () =>
  create<StepsPreview>(() => ({ on: false, install: FRESH, questDone: {} })),
);

let timer: number | undefined;

function clearTimer(): void {
  window.clearInterval(timer);
  window.clearTimeout(timer);
  timer = undefined;
}

export function startStepsPreview(): void {
  clearTimer();
  useStepsPreview.setState({ on: true, install: FRESH, questDone: {} });
}

export function stopStepsPreview(): void {
  clearTimer();
  useStepsPreview.setState({ on: false, install: FRESH, questDone: {} });
}

function stageAt(elapsed: number): InstallView | null {
  let offset = 0;
  let from = 0;
  for (const st of TOOL_TIMINGS) {
    if (elapsed < offset + st.ms) {
      const fraction = from + ((st.to - from) * (elapsed - offset)) / st.ms;
      return { ...FRESH, phase: "installing", tool: st.tool, step: st.step, fraction, status: status(false, false) };
    }
    offset += st.ms;
    from = st.to;
  }
  return null;
}

function finish(): void {
  useStepsPreview.setState((s) => ({
    install: { ...FRESH, phase: "done", tool: "yt-dlp", fraction: 1, status: status(true, true) },
    questDone: { ...s.questDone, tools: Date.now() },
  }));
  timer = window.setTimeout(() => {
    useStepsPreview.setState((s) => ({ install: { ...s.install, phase: "idle", tool: null } }));
  }, DONE_HOLD_MS);
}

/** Plays the fake install; a press while it runs does nothing, like the real button. */
function runPreviewInstall(): void {
  const s = useStepsPreview.getState();
  if (!s.on || s.install.phase === "installing" || s.questDone.tools !== undefined) return;
  clearTimer();
  const startedAt = performance.now();
  timer = window.setInterval(() => {
    const view = stageAt(performance.now() - startedAt);
    if (view) {
      useStepsPreview.setState({ install: view });
      return;
    }
    clearTimer();
    finish();
  }, TICK_MS);
}

export function previewQuestRun(id: StarterQuestId): void {
  if (id === "tools") {
    runPreviewInstall();
    return;
  }
  useStepsPreview.setState((s) => ({ questDone: { ...s.questDone, [id]: Date.now() } }));
}
