import type { DownloadJob } from "@/downloadQueue";
import { isMuted } from "@/notifications/mute";

/** The finished song holds the pill this long when the next one is already lined up. */
export const ISLAND_DONE_HOLD_MS = 1200;
/** With the queue empty the check stays a little longer before the pill leaves. */
export const ISLAND_DONE_FINAL_MS = 2600;

export type IslandDoneStreak = {
  key: string;
  title: string;
  thumbnail: string | null;
  at: number;
  /** Downloads finished since the island last went quiet. */
  count: number;
};

let streak: IslandDoneStreak | null = null;
const listeners = new Set<() => void>();

/**
 * Call before the finished job leaves the queue: the island swaps the pill to the check in the same
 * frame, so it never drops to empty and pops back up with a separate notice.
 */
export function noteIslandDownloadDone(job: DownloadJob, now = Date.now()): void {
  if (isMuted("downloads")) return;
  streak = {
    key: job.id,
    title: job.metadata?.title || job.title?.trim() || "Download",
    thumbnail: job.metadata?.thumbnail ?? null,
    at: now,
    count: (streak?.count ?? 0) + 1,
  };
  for (const fn of listeners) fn();
}

export function getIslandDoneStreak(): IslandDoneStreak | null {
  return streak;
}

export function endIslandDoneStreak(): void {
  streak = null;
}

export function subscribeIslandDownloadDone(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Ms the finished lead still holds the pill; 0 once it has handed off or should leave. */
export function islandDoneLeft(done: IslandDoneStreak | null, activeJobs: number, now: number): number {
  if (!done) return 0;
  return Math.max(0, done.at + (activeJobs > 0 ? ISLAND_DONE_HOLD_MS : ISLAND_DONE_FINAL_MS) - now);
}
