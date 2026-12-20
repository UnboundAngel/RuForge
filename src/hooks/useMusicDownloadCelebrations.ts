import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { DownloadJob } from "@/downloadQueue";
import { jobHasDownloadTransferStarted } from "@/downloadQueue";
import { jobWasActive } from "@/lib/musicExploreDownloadStatus";
import { takeMusicDownloadManualCancel } from "@/lib/musicDownloadManualCancel";
import { extractYouTubeVideoId, youtubeUrlsMatch } from "@/youtubeUrl";
import type { CollapsedCelebrate } from "@/components/music/MusicExploreDownloadCollapsed";
import { useRuforgeStore } from "@/store/ruforgeStore";

export const MUSIC_DOWNLOAD_CELEBRATE_HOLD_MS = 2100;

function clampStartPct(raw: number): number {
  if (!Number.isFinite(raw)) return 0;
  return Math.min(99, Math.max(0, raw));
}

function thumbForJob(job: DownloadJob): string | null {
  const fromMeta = job.metadata?.thumbnail?.trim();
  if (fromMeta) return fromMeta;
  const videoId = extractYouTubeVideoId(job.url);
  return videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null;
}

function jobShowedIndeterminateProgress(job: DownloadJob): boolean {
  const pct = job.progress?.percentage ?? 0;
  if (pct >= 100) return false;
  return (
    job.status === "queued" ||
    job.status === "paused" ||
    (job.status === "downloading" && !jobHasDownloadTransferStarted(job))
  );
}

function terminalPayload(prevJob: DownloadJob, kind: CollapsedCelebrate["kind"]): CollapsedCelebrate {
  const holdIndeterminate = kind === "cancel" && jobShowedIndeterminateProgress(prevJob);
  return {
    kind,
    url: prevJob.url,
    title: prevJob.title?.trim() || prevJob.metadata?.title?.trim() || "Track",
    thumbnail: thumbForJob(prevJob),
    startPct: clampStartPct(prevJob.progress?.percentage ?? 0),
    ...(holdIndeterminate ? { holdIndeterminate: true } : {}),
  };
}

/** A failed row, or a timeout that was already on screen, is not a new ending to celebrate. */
function alreadySettled(prev: DownloadJob[], cur: DownloadJob | undefined): boolean {
  if (cur?.status === "failed") return true;
  return cur?.status === "timed_out" && prev.some((j) => j.id === cur.id && j.status === "timed_out");
}

export function detectDownloadJobCelebrations(
  prev: DownloadJob[],
  next: DownloadJob[],
): CollapsedCelebrate[] {
  const out: CollapsedCelebrate[] = [];
  const cancels: CollapsedCelebrate[] = [];
  const handled = new Set<string>();

  for (const prevJob of prev) {
    if (!jobWasActive(prevJob)) continue;

    const key = extractYouTubeVideoId(prevJob.url) ?? prevJob.url;
    if (handled.has(key)) continue;

    if (next.some((j) => youtubeUrlsMatch(j.url, prevJob.url) && jobWasActive(j))) {
      continue;
    }

    const cur = next.find((j) => youtubeUrlsMatch(j.url, prevJob.url));
    if (alreadySettled(prev, cur)) continue;

    handled.add(key);

    if (takeMusicDownloadManualCancel(prevJob.url)) {
      cancels.push(terminalPayload(prevJob, "cancel"));
      continue;
    }

    out.push({
      ...terminalPayload(prevJob, "complete"),
      warning: cur?.status === "timed_out",
    });
  }

  // Clearing several rows at once leaves nothing to look at: a hold per row kept removed videos on the chip.
  return cancels.length === 1 ? [...cancels, ...out] : out;
}

function useCelebrationQueue() {
  const pendingRef = useRef<CollapsedCelebrate[]>([]);
  const activeRef = useRef(false);
  const [celebrating, setCelebrating] = useState<CollapsedCelebrate | null>(null);

  // The hold timer belongs to the current celebration, so an effect re-run (StrictMode,
  // Fast Refresh) re-arms it instead of leaving a celebration on screen forever.
  useEffect(() => {
    activeRef.current = celebrating != null;
    if (!celebrating) return;
    const timer = setTimeout(() => {
      const next = pendingRef.current.shift() ?? null;
      activeRef.current = next != null;
      setCelebrating(next);
    }, MUSIC_DOWNLOAD_CELEBRATE_HOLD_MS);
    return () => clearTimeout(timer);
  }, [celebrating]);

  const enqueue = useCallback((items: CollapsedCelebrate[]) => {
    if (items.length === 0) return;
    pendingRef.current.push(...items);
    if (activeRef.current) return;
    activeRef.current = true;
    setCelebrating(pendingRef.current.shift() ?? null);
  }, []);

  return { celebrating, enqueue };
}

export function useMusicDownloadCelebrations(downloadJobs: DownloadJob[]) {
  const prevRef = useRef(downloadJobs);
  const { celebrating, enqueue } = useCelebrationQueue();

  useLayoutEffect(() => {
    const prev = prevRef.current;
    prevRef.current = downloadJobs;
    enqueue(detectDownloadJobCelebrations(prev, downloadJobs));
  }, [downloadJobs, enqueue]);

  return celebrating;
}

/**
 * Same celebrations, fed straight from the store so the caller doesn't re-render on every
 * download progress event, only when a celebration starts or ends.
 */
export function useStoreDownloadCelebrations() {
  const { celebrating, enqueue } = useCelebrationQueue();

  useEffect(
    () =>
      useRuforgeStore.subscribe((s, prev) => {
        if (s.downloadJobs === prev.downloadJobs) return;
        enqueue(detectDownloadJobCelebrations(prev.downloadJobs, s.downloadJobs));
      }),
    [enqueue],
  );

  return celebrating;
}
