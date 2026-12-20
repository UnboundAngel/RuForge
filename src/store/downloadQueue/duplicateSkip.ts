import { invoke } from "@tauri-apps/api/core";
import {
  LIBRARY_DUPLICATE_SKIP_MESSAGE,
  LIBRARY_DUPLICATE_SKIP_ROW_MS,
  type DownloadJob,
} from "../../downloadQueue";
import { findLibraryDuplicate } from "../../duplicateDownload";
import type { RuforgeStore } from "../ruforgeStoreTypes";

const skippedJobRemovalTimers = new Map<string, ReturnType<typeof setTimeout>>();
const timedOutJobRemovalTimers = new Map<string, ReturnType<typeof setTimeout>>();

/** Match collapsed music explore celebration duration. */
const TIMED_OUT_JOB_ROW_MS = 2100;

/** Coalesce gallery scans when the downloader needs library rows (duplicate banner / auto-skip). */
let entriesFetchForDuplicateCheckInflight: Promise<void> | null = null;

export async function ensureLibraryEntriesLoaded(get: () => RuforgeStore): Promise<void> {
  if (get().entries.length > 0) return;
  if (!entriesFetchForDuplicateCheckInflight) {
    entriesFetchForDuplicateCheckInflight = get()
      .fetchEntries({
        manageLoadingStart: false,
        skipPosterBackfill: true,
        skipScrubBackfill: true,
      })
      .then(() => undefined)
      .finally(() => {
        entriesFetchForDuplicateCheckInflight = null;
      });
  }
  await entriesFetchForDuplicateCheckInflight;
}

export async function ensureEntriesForDuplicateCheck(get: () => RuforgeStore): Promise<void> {
  if (!get().settings.skipDuplicatesAutomatically) return;
  await ensureLibraryEntriesLoaded(get);
}

export function isYtDlpStartCancelledError(message: string): boolean {
  return /cancelled before yt-dlp could start/i.test(message);
}

export function isDownloadStartTimeoutError(message: string): boolean {
  return /yt-dlp timed out after \d+s/i.test(message);
}

export async function killDownloadJobIfStillActive(jobId: string): Promise<void> {
  try {
    await invoke("pause_download_job", { jobId });
  } catch (e) {
    console.warn("[RuForge] cleanup pause_download_job:", e);
  }
}

export function clearSkippedJobRemovalTimer(jobId: string): void {
  const t = skippedJobRemovalTimers.get(jobId);
  if (t) {
    clearTimeout(t);
    skippedJobRemovalTimers.delete(jobId);
  }
}

export function shouldAutoSkipLibraryDuplicate(get: () => RuforgeStore, url: string): boolean {
  if (!get().settings.skipDuplicatesAutomatically) return false;
  return findLibraryDuplicate(url, get().entries) != null;
}

export function markJobSkippedLibraryDuplicate(jobs: DownloadJob[], jobId: string): DownloadJob[] {
  return jobs.map((j) =>
    j.id === jobId
      ? {
          ...j,
          status: "skipped" as const,
          error: LIBRARY_DUPLICATE_SKIP_MESSAGE,
          progress: null,
          resumeOnStart: false,
        }
      : j,
  );
}

export function clearTimedOutJobRemovalTimer(jobId: string): void {
  const t = timedOutJobRemovalTimers.get(jobId);
  if (t) {
    clearTimeout(t);
    timedOutJobRemovalTimers.delete(jobId);
  }
}

export function scheduleTimedOutJobRemoval(get: () => RuforgeStore, jobId: string): void {
  if (timedOutJobRemovalTimers.has(jobId)) return;
  const timer = setTimeout(() => {
    timedOutJobRemovalTimers.delete(jobId);
    void get().removeDownloadJob(jobId);
  }, TIMED_OUT_JOB_ROW_MS);
  timedOutJobRemovalTimers.set(jobId, timer);
}

export function scheduleSkippedJobRemoval(get: () => RuforgeStore, jobId: string): void {
  if (skippedJobRemovalTimers.has(jobId)) return;
  const timer = setTimeout(() => {
    skippedJobRemovalTimers.delete(jobId);
    void get().removeDownloadJob(jobId);
  }, LIBRARY_DUPLICATE_SKIP_ROW_MS);
  skippedJobRemovalTimers.set(jobId, timer);
}

/** Returns true when the job was marked `skipped` (caller must not start yt-dlp). */
export async function trySkipLibraryDuplicateJob(
  get: () => RuforgeStore,
  jobId: string,
  url: string,
): Promise<boolean> {
  if (!get().settings.skipDuplicatesAutomatically) return false;
  await ensureEntriesForDuplicateCheck(get);
  if (!findLibraryDuplicate(url, get().entries)) return false;
  const job = get().downloadJobs.find((j) => j.id === jobId);
  if (!job || job.status === "skipped") return true;
  get().skipDownloadJobAsLibraryDuplicate(jobId);
  return true;
}
