import type { DownloadJob } from "../../../downloadQueue";

/** The value every row agrees on, or null when rows differ or none has one. */
export function sharedJobValue(
  jobs: readonly DownloadJob[],
  pick: (job: DownloadJob) => string | null | undefined,
): string | null {
  const values = new Set(jobs.map((j) => pick(j)?.trim() || ""));
  const [only] = values;
  return values.size === 1 && only ? only : null;
}

/** The playlist link every row shares, or a lone video's own; null for a mixed queue. */
export function queueLinkOf(jobs: readonly DownloadJob[]): string | null {
  if (jobs.length === 1) return jobs[0]!.url;
  return jobs.length > 1 ? sharedJobValue(jobs, (j) => j.options.playlistSourceUrl) : null;
}
