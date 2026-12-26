import { normalizeYouTubeUrlForCompare, reviveThumbnails } from "./youtubeUrl";
import { readQueueRaw, writeQueueRaw } from "./downloadQueueDisk";
import { normalizePersistedOptions } from "./downloadQueueOptions";
import { createDownloadJobId, downloadJobDestinationKey, type DownloadJob } from "./downloadQueue";

function normalizePersistedDownloadJob(j: DownloadJob): DownloadJob | null {
  if (!j || typeof j.id !== "string" || typeof j.url !== "string") return null;
  if (
    j.status !== "queued" &&
    j.status !== "paused" &&
    j.status !== "downloading"
  ) {
    return null;
  }

  const wasActive = j.status === "downloading";

  /**
   * Music mode has no queue UI to resume from, so songs headed for a playlist go straight back
   * into the auto pump. A fresh id keeps the killed yt-dlp's late "paused" event off the new row.
   */
  if (j.enqueueSource === "musicPlaylistAdd") {
    return {
      ...j,
      id: createDownloadJobId(),
      status: "queued",
      approval: "auto",
      options: normalizePersistedOptions(j.options),
      resumeOnStart: wasActive || j.status === "paused" || j.resumeOnStart === true,
      error: null,
      progress: null,
      downloadingSince: undefined,
    };
  }

  /** yt-dlp does not survive a full app reload — show the row as paused until the user resumes. */
  const status: DownloadJob["status"] = wasActive ? "paused" : j.status;

  let approval = j.approval;
  if (!approval) {
    approval = status === "paused" ? "manual" : "held";
  } else if (status === "queued" && approval === "auto") {
    /** Never auto-start a cold session from sessionStorage (pre-download queue). */
    approval = "held";
  } else if (status === "paused" && approval === "auto") {
    /** Paused / in-flight rows must not re-enter the auto pump on refresh. */
    approval = "manual";
  }

  const resumeOnStart =
    wasActive || j.resumeOnStart === true ? true : Boolean(j.resumeOnStart);

  return {
    ...j,
    status,
    approval,
    options: normalizePersistedOptions(j.options),
    resumeOnStart,
    error: wasActive ? null : j.error,
  };
}

function downloadJobUrlRank(j: DownloadJob): number {
  if (j.status === "downloading") return 4;
  if (j.status === "paused") return 3;
  if (j.status === "queued") return 2;
  return 1;
}

function collapseKey(j: DownloadJob): string {
  return `${normalizeYouTubeUrlForCompare(j.url)}\u0000${downloadJobDestinationKey(j.options)}`;
}

/**
 * One queue row per video URL and destination, keeping the most active / newest job. A track
 * shared by two playlists keeps a row per playlist folder.
 */
export function collapseDownloadJobsByUrl(jobs: DownloadJob[]): DownloadJob[] {
  const byUrl = new Map<string, DownloadJob>();
  for (const j of jobs) {
    const key = collapseKey(j);
    const prev = byUrl.get(key);
    if (!prev) {
      byUrl.set(key, j);
      continue;
    }
    const keep =
      downloadJobUrlRank(j) > downloadJobUrlRank(prev) ||
      (downloadJobUrlRank(j) === downloadJobUrlRank(prev) &&
        j.createdAt >= prev.createdAt)
        ? j
        : prev;
    byUrl.set(key, keep);
  }
  return jobs.filter((j) => byUrl.get(collapseKey(j)) === j);
}

export function loadPersistedDownloadJobs(): DownloadJob[] {
  try {
    const raw = readQueueRaw();
    if (!raw) return [];
    const parsed = JSON.parse(raw, reviveThumbnails) as DownloadJob[];
    if (!Array.isArray(parsed)) return [];
    const normalized = parsed
      .map((j) => normalizePersistedDownloadJob(j as DownloadJob))
      .filter((j): j is DownloadJob => j != null);
    return collapseDownloadJobsByUrl(normalized);
  } catch {
    return [];
  }
}

/** Store bootstrap: restored queue + a sensible hero focus (no pump). */
export function loadInitialDownloadQueueState(): {
  downloadJobs: DownloadJob[];
  focusedJobId: string | null;
} {
  const downloadJobs = loadPersistedDownloadJobs();
  const focusedJobId =
    downloadJobs.find((j) => j.status === "paused")?.id ??
    downloadJobs.find((j) => j.status === "queued")?.id ??
    null;
  return { downloadJobs, focusedJobId };
}

export function persistDownloadJobs(jobs: DownloadJob[]) {
  try {
    const toSave = jobs.filter(
      (j) =>
        j.status === "queued" ||
        j.status === "paused" ||
        j.status === "downloading",
    );
    writeQueueRaw(toSave.length === 0 ? null : JSON.stringify(toSave));
  } catch {
    /* unserializable job: keep the last saved queue */
  }
}
