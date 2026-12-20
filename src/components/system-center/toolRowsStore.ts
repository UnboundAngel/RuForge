import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";
import type { ToolsInstallProgress } from "@/store/toolsInstallStore";

export type HealthTool = "yt-dlp" | "FFmpeg" | "FFprobe" | "Deno";
type RowStep = "waiting" | "downloading" | "checking" | "unpacking" | "ready";
/** `bytes` is the tool's download size, 0 when its installer only reports a percent. */
export type RowProgress = { step: RowStep; fraction: number; bytes: number };

type ToolRows = {
  rows: Partial<Record<HealthTool, RowProgress>>;
  /** Debugging: while on, the Health tab shows `previewMissing` instead of the real tools. */
  previewOn: boolean;
  previewMissing: Partial<Record<HealthTool, boolean>>;
  previewRunning: boolean;
};

/** Per-row install progress for My RuForge > Health, fed by the real installers and the Debugging preview. */
export const useToolRowsStore = keepAcrossHmr(import.meta.hot, () => create<ToolRows>(() => ({
  rows: {},
  previewOn: false,
  previewMissing: {},
  previewRunning: false,
})));

export const READY: RowProgress = { step: "ready", fraction: 1, bytes: 0 };

export const isInFlight = (p: RowProgress | undefined): p is RowProgress => p != null && p.step !== "ready";

export function setToolRows(tools: readonly HealthTool[], progress: RowProgress | null): void {
  useToolRowsStore.setState((s) => {
    const rows = { ...s.rows };
    for (const t of tools) {
      if (progress) rows[t] = progress;
      else delete rows[t];
    }
    return { rows };
  });
}

const FFMPEG = ["FFmpeg", "FFprobe"] as const;
const TOOLS = ["yt-dlp", ...FFMPEG] as const;
const TOOLS_STEP = { downloading: "downloading", verifying: "checking", extracting: "unpacking" } as const;

function settle(tools: readonly HealthTool[]): void {
  const { rows } = useToolRowsStore.getState();
  setToolRows(tools.filter((t) => isInFlight(rows[t])), READY);
}

/** ffmpeg's archive carries FFprobe too, so both rows move together; yt-dlp starts only once it is unpacked. */
export function noteToolsProgress(p: ToolsInstallProgress): void {
  if (p.phase === "error") return setToolRows(TOOLS, null);
  if (p.phase === "done") return settle(TOOLS);
  if (p.phase === "checking" || !p.tool) return;
  if (p.tool === "yt-dlp") settle(FFMPEG);
  setToolRows(p.tool === "ffmpeg" ? FFMPEG : ["yt-dlp"], {
    step: TOOLS_STEP[p.phase],
    fraction: p.total ? p.received / p.total : 0,
    bytes: p.total,
  });
}

const DENO_STEP: Record<string, RowStep | undefined> = {
  downloading: "downloading",
  extracting: "unpacking",
  verifying: "checking",
  done: "ready",
};

export function noteDenoProgress(p: { phase: string; percent?: number | null }): void {
  const step = DENO_STEP[p.phase];
  if (!step) return;
  // Deno's download fills 0 to 85%; unpacking and its version check take the rest.
  const fraction = step !== "downloading" ? 1 : typeof p.percent === "number" ? Math.min(1, p.percent / 85) : 0;
  setToolRows(["Deno"], { step, fraction, bytes: 0 });
}
