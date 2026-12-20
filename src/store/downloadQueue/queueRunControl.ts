import type { DownloadJob } from "../../downloadQueue";
import type { RuforgeStore } from "../ruforgeStoreTypes";

/** Held rows wait for Download; paused rows (including ones a restart cut off) wait for Resume. */
export function jobWaitsForUser(job: DownloadJob): boolean {
  return (job.status === "queued" && job.approval === "held") || job.status === "paused";
}

/** Resume one at a time so each sees the slots the previous one took. */
export async function resumePausedDownloadJobs(get: () => RuforgeStore): Promise<void> {
  for (const job of get().downloadJobs.filter((j) => j.status === "paused")) {
    await get().resumeDownloadJob(job.id);
  }
}

export async function startWaitingDownloads(get: () => RuforgeStore): Promise<void> {
  await resumePausedDownloadJobs(get);
  get().releaseHeldDownloadJobs();
  get().pumpDownloadQueue();
}

/** Queued rows pause first: pausing a running one pumps, and the pump would start the next queued row. */
export async function pauseAllDownloads(get: () => RuforgeStore): Promise<void> {
  const jobs = get().downloadJobs;
  for (const job of jobs.filter((j) => j.status === "queued" && j.approval !== "held")) {
    await get().pauseDownloadJob(job.id);
  }
  await Promise.all(
    jobs.filter((j) => j.status === "downloading").map((j) => get().pauseDownloadJob(j.id)),
  );
}
