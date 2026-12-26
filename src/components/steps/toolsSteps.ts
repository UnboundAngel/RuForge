import { Clapperboard, Download, type IconType } from "@/components/icons/blade/icons";

import { toolsPercent, useToolsInstallStore, type ToolsStatus } from "@/store/toolsInstallStore";
import type { SketchKind } from "./StepSketch";

/** The slice of install state the steps read; the Debugging preview hands in a fake one. */
export type InstallView = Pick<
  ReturnType<typeof useToolsInstallStore.getState>,
  "phase" | "kind" | "tool" | "step" | "fraction" | "status"
>;
type Work = { text: string; sketch: SketchKind };
type DownloadTool = "ffmpeg" | "yt-dlp";

/** What each tool is for, in words that need no knowing what ffmpeg is. */
const PLAIN: Record<DownloadTool, { name: string; label: string; Icon: IconType }> = {
  ffmpeg: { name: "the video converter", label: "Get the video converter", Icon: Clapperboard },
  "yt-dlp": { name: "the downloader", label: "Get the downloader", Icon: Download },
};

/** The backend installs the converter first, then the downloader; a progress event for the second means the first is in. */
const ORDER: DownloadTool[] = ["ffmpeg", "yt-dlp"];

function installed(status: ToolsStatus | null, tool: DownloadTool): boolean {
  if (!status) return false;
  return tool === "ffmpeg" ? status.ffmpeg && status.ffprobe : status.ytdlp;
}

function firstTimeInstall(s: InstallView): boolean {
  return s.kind === "download" && (s.tool === null || s.tool === "ffmpeg" || s.tool === "yt-dlp");
}

/** Plain words for what the first-time tools install is doing, or null when it isn't running. */
export function toolsWork(s: InstallView): Work | null {
  if (s.phase !== "installing" || !firstTimeInstall(s)) return null;
  if (s.tool !== "ffmpeg" && s.tool !== "yt-dlp") return { text: "Getting ready", sketch: "starting" };
  const name = PLAIN[s.tool].name;
  if (s.step === "verifying") return { text: `Checking ${name}`, sketch: "checking" };
  if (s.step === "extracting") return { text: `Unpacking ${name}`, sketch: "unpacking" };
  return { text: `Getting ${name}, ${toolsPercent(s.fraction)}%`, sketch: "downloading" };
}

function toolDone(s: InstallView, tool: DownloadTool): boolean {
  if (installed(s.status, tool)) return true;
  if (s.phase === "done" && firstTimeInstall(s)) return true;
  return s.phase === "installing" && s.tool !== null && ORDER.indexOf(s.tool as DownloadTool) > ORDER.indexOf(tool);
}

/** The two tools as steps, ticked off as the install moves through them, before the status refresh catches up. */
export function toolSteps(s: InstallView) {
  const work = toolsWork(s);
  return ORDER.map((tool) => ({
    id: tool,
    label: PLAIN[tool].label,
    Icon: PLAIN[tool].Icon,
    done: toolDone(s, tool),
    working: work && (s.tool === tool || (s.tool === null && tool === "ffmpeg")) ? work : null,
  }));
}
