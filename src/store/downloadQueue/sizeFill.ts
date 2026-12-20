import type { StoreApi } from "zustand";
import { ytdlpFormatForDownloadJob, ytdlpVideoFormatForMetadata } from "../../downloadFormat";
import { snapshotWithResolvedFileSize } from "../../downloadJobFileSizes";
import { downloadJobMediaNeedsHydration, type DownloadJob } from "../../downloadQueue";
import { persistDownloadJobs } from "../../downloadQueuePersist";
import { fetchPlaylistRowSizes, type PlaylistRowSize } from "../../downloadVideoInfoFetch";
import { downloadJobEstimateBytes } from "../../storageFit";
import { extractYouTubeVideoId } from "../../youtubeUrl";
import type { RuforgeStore } from "../ruforgeStoreTypes";
import { syncStorageFlags } from "./storageGate";

type Get = () => RuforgeStore;
type Set = StoreApi<RuforgeStore>["setState"];
type Row = { job: DownloadJob; videoId: string; format: string; cookies: string };

const ROWS_PER_BATCH = 5;
/** Jobs already probed this session, sized or not, so a row yt-dlp has no size for is not retried. */
const attempted = new Set<string>();
const listeners = new Set<() => void>();
let wanted = 0;
let running = false;

/** The running fill will still try this sizeless job, so its size can still land. */
const isPending = (job: DownloadJob): boolean =>
  running && !attempted.has(job.id) && extractYouTubeVideoId(job.url) != null;
let pendingSnapshot = (job: DownloadJob) => isPending(job);

function bump(): void {
  // A new function identity is the external-store snapshot that tells React the answer moved.
  pendingSnapshot = (job) => isPending(job);
  listeners.forEach((l) => l());
}

export function subscribeQueuedJobSizeFill(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function queuedJobSizePendingSnapshot(): (job: DownloadJob) => boolean {
  return pendingSnapshot;
}

function probeFormat(job: DownloadJob, settings: RuforgeStore["settings"]): string {
  // Same selector hydration probes with, so the size matches the quality the job downloads at.
  const format = ytdlpFormatForDownloadJob(job.options, settings);
  return ytdlpVideoFormatForMetadata(
    settings.preferredQuality,
    format.includes("bestaudio") ? undefined : format,
  );
}

function needsSize(job: DownloadJob): boolean {
  return (
    (job.status === "queued" || job.status === "paused") &&
    !attempted.has(job.id) &&
    !downloadJobMediaNeedsHydration(job.metadata) &&
    downloadJobEstimateBytes(job) == null
  );
}

/** Up to a batch of sizeless jobs that share one format and cookie source, so one probe covers them. */
function nextBatch(get: Get): Row[] {
  const { downloadJobs, settings } = get();
  const rows: Row[] = [];
  for (const job of downloadJobs) {
    if (rows.length >= ROWS_PER_BATCH) break;
    if (!needsSize(job)) continue;
    const videoId = extractYouTubeVideoId(job.url);
    if (!videoId) continue;
    const format = probeFormat(job, settings);
    const cookies = `${job.options.browserCookies ?? ""}|${job.options.cookieFile ?? ""}`;
    if (rows.length > 0 && (rows[0].format !== format || rows[0].cookies !== cookies)) continue;
    rows.push({ job, videoId, format, cookies });
  }
  return rows;
}

function applySizes(get: Get, set: Set, rows: Row[], sizes: PlaylistRowSize[]): void {
  const byVideo = new Map(sizes.map((s) => [s.id.trim(), s]));
  const byJob = new Map<string, PlaylistRowSize>();
  for (const row of rows) {
    const size = byVideo.get(row.videoId);
    if (size) byJob.set(row.job.id, size);
  }
  if (byJob.size === 0) return;
  set((s) => ({
    downloadJobs: s.downloadJobs.map((j) => {
      const size = byJob.get(j.id);
      if (!size || !j.metadata) return j;
      const metadata = {
        ...j.metadata,
        fileSizeBytesAudio: size.fileSizeBytesAudio ?? j.metadata.fileSizeBytesAudio ?? null,
        fileSizeBytesVideo: size.fileSizeBytesVideo ?? j.metadata.fileSizeBytesVideo ?? null,
      };
      return { ...j, metadata: snapshotWithResolvedFileSize(metadata, j.options.audioOnly === true) };
    }),
  }));
  persistDownloadJobs(get().downloadJobs);
  syncStorageFlags(get, set);
}

async function run(get: Get, set: Set): Promise<void> {
  if (running) return;
  running = true;
  bump();
  try {
    while (wanted > 0) {
      const rows = nextBatch(get);
      if (rows.length === 0) return;
      rows.forEach((r) => attempted.add(r.job.id));
      const first = rows[0].job.options;
      try {
        const sizes = await fetchPlaylistRowSizes(
          rows.map((r) => r.job.url),
          rows[0].format,
          { browserCookies: first.browserCookies, cookieFile: first.cookieFile },
        );
        applySizes(get, set, rows, sizes);
      } catch (e: unknown) {
        console.warn(`[RuForge] queued size fill stopped: ${e}`);
        return;
      }
      bump();
    }
  } finally {
    running = false;
    bump();
  }
}

/**
 * Queued rows often carry no size (a playlist queued before its sizes filled in, imports), and
 * hydration skips rows that already have a title and thumbnail. While the queue is on screen this
 * probes the sizeless rows a few at a time. Returns the stop function.
 */
export function startQueuedJobSizeFill(get: Get, set: Set): () => void {
  wanted += 1;
  void run(get, set);
  return () => {
    wanted -= 1;
  };
}
