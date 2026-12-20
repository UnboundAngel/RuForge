import type { DownloadJob } from "@/downloadQueue";
import { extractYouTubeUrlFromText, extractYouTubeVideoId } from "@/youtubeUrl";

export const BAD_LINK_COPY = "That's not a YouTube link. Try copying it from the address bar";

export type WelcomeDownloadPhase = "idle" | "waiting-tools" | "downloading" | "done" | "failed";

export type TrackedDownload = { url: string; audio: boolean; jobId: string | null; failed: boolean };

/** A single video only: a bare playlist link would queue a whole list from the first-run screen. */
export function parseWelcomeLink(text: string): { ok: true; url: string } | { ok: false; error: string } {
  const url = extractYouTubeUrlFromText(text);
  if (!url || !extractYouTubeVideoId(url)) return { ok: false, error: BAD_LINK_COPY };
  return { ok: true, url };
}

/**
 * The job leaves the queue on success and on cancel alike, so a gone id counts as done only once the
 * video is in the library; otherwise the user cancelled and the quest asks for a link again. A failed
 * or timed out job stays listed. A held job is the one waiting on the tools.
 */
export function deriveDownloadPhase(
  tracked: Pick<TrackedDownload, "jobId" | "failed"> | null,
  job: Pick<DownloadJob, "status" | "approval" | "progress"> | undefined,
  inLibrary: boolean,
): { phase: WelcomeDownloadPhase; percent: number } {
  if (!tracked) return { phase: "idle", percent: 0 };
  if (tracked.failed || !tracked.jobId) return { phase: "failed", percent: 0 };
  if (!job) return inLibrary ? { phase: "done", percent: 100 } : { phase: "idle", percent: 0 };
  if (job.status === "failed" || job.status === "timed_out") return { phase: "failed", percent: 0 };
  if (job.status === "completed" || job.status === "skipped") return { phase: "done", percent: 100 };
  if (job.approval === "held") return { phase: "waiting-tools", percent: 0 };
  const pct = job.progress?.percentage ?? 0;
  return { phase: "downloading", percent: Math.round(Math.min(100, Math.max(0, pct))) };
}
