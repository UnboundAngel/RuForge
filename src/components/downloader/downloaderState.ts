import { useState } from "react";
import type { DownloadJob } from "@/downloadQueue";
import { jobWaitsForUser } from "@/store/downloadQueue/queueRunControl";
import { toolsMissing, toolsRailLabel, useToolsInstallStore } from "@/store/toolsInstallStore";

export type RailQueueMode = "start" | "pause" | null;

/** Start when nothing runs and something waits on the user; pause while anything runs. */
export function railQueueMode(activeJobs: DownloadJob[], celebrating: boolean): RailQueueMode {
  if (celebrating) return null;
  if (activeJobs.some((j) => j.status === "downloading")) return "pause";
  return activeJobs.some(jobWaitsForUser) ? "start" : null;
}

/** Tooltip for the downloader rail button while tools install or after a failed install. */
export function useToolsRailTooltip(): string | null {
  return useToolsInstallStore(toolsRailLabel);
}

/**
 * True while the Download tab should be the setup screen instead of the link field. It holds through the install's
 * finishing beat, so the last check writes in and the marker reaches "Paste a link" before the field takes over.
 */
export function useDownloadSetupShown(): boolean {
  const missing = useToolsInstallStore((s) => toolsMissing(s.status));
  const finishing = useToolsInstallStore((s) => s.phase === "done");
  const [held, setHeld] = useState(missing);
  if (missing && !held) setHeld(true);
  if (!missing && held && !finishing) setHeld(false);
  return missing || held;
}
