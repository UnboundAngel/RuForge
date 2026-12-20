import {
  toolsMissing,
  toolsPercent,
  type ToolsInstallKind,
  type ToolsInstallPhase,
  type ToolsInstallStep,
  type ToolsInstallTool,
  type ToolsStatus,
} from "@/store/toolsInstallStore";

/** What the welcome's tools quest and side quest show, worked out from one snapshot of the install. */

/** starting: asked for, no bytes yet. finishing: installed, waiting on the status to say so. */
type SetupStage = "starting" | "downloading" | "checking" | "unpacking" | "finishing";

export type SetupRowState =
  | { kind: "idle" }
  | { kind: "working"; percent: number; name: string; stage: SetupStage }
  | { kind: "ready" }
  | { kind: "error"; message: string };

export type RunState = {
  status: ToolsStatus | null;
  phase: ToolsInstallPhase;
  installKind: ToolsInstallKind;
  tool: ToolsInstallTool | null;
  step: ToolsInstallStep;
  fraction: number;
  error: string | null;
};

type Working = Extract<SetupRowState, { kind: "working" }>;

/** What the busy button says, so every part of the install reads as moving. */
export function workingAction(w: Working): string {
  if (w.stage === "starting") return "Starting";
  if (w.stage === "checking") return `Checking ${w.name}`;
  if (w.stage === "unpacking") return `Unpacking ${w.name}`;
  if (w.stage === "finishing") return "Almost there";
  return `Getting ${w.name}`;
}

/** The status the pen carries at its nib. */
export function workingCarry(w: Working): string {
  if (w.stage === "downloading") return `${w.name}  ${w.percent}%`;
  return workingAction(w).toLowerCase();
}

const TOOLS_SHARE = 0.7;

const rowFraction = (row: SetupRowState | null): number => {
  if (!row) return 0;
  if (row.kind === "ready") return 1;
  return row.kind === "working" ? row.percent / 100 : 0;
};

/**
 * How far the tools leg is inked: the tools fill all of it, or 70% when the codec pack follows them on
 * the same leg (linux), so the pack's progress shows where the user is looking.
 */
export function legProgress(tools: SetupRowState, codec: SetupRowState | null, codecFollows: boolean): number {
  if (!codecFollows) return rowFraction(tools);
  return TOOLS_SHARE * rowFraction(tools) + (1 - TOOLS_SHARE) * rowFraction(codec);
}

const firstLine =(error: string | null, fallback: string) => error?.split("\n")[0] ?? fallback;

const STEP_STAGE: Record<ToolsInstallStep, SetupStage> = {
  downloading: "downloading",
  verifying: "checking",
  extracting: "unpacking",
};

export function toolsRow(s: RunState): SetupRowState {
  // The first-time install names no tool until its first bytes land; a yt-dlp self-update is not ours.
  const ours = s.installKind === "download" && (s.tool === "ffmpeg" || s.tool === "yt-dlp" || s.tool === null);
  const percent = toolsPercent(s.fraction);
  if (ours && s.phase === "installing") {
    return { kind: "working", percent, name: s.tool ?? "tools", stage: s.tool ? STEP_STAGE[s.step] : "starting" };
  }
  if (ours && s.phase === "error") return { kind: "error", message: firstLine(s.error, "Could not download the tools") };
  if (s.status && !toolsMissing(s.status)) return { kind: "ready" };
  // Done lands a beat before the refreshed status; without this the quest flashed back to idle.
  if (ours && s.phase === "done") return { kind: "working", percent: 100, name: "tools", stage: "finishing" };
  return { kind: "idle" };
}

export function codecRow(s: RunState): SetupRowState | null {
  const pack = s.status?.codecPack;
  if (!pack) return null;
  if (pack.installed) return { kind: "ready" };
  if (s.tool !== "codec") return { kind: "idle" };
  if (s.phase === "installing") return { kind: "working", percent: toolsPercent(s.fraction), name: "codec pack", stage: "starting" };
  if (s.phase === "error") return { kind: "error", message: firstLine(s.error, "The install failed") };
  return { kind: "idle" };
}
