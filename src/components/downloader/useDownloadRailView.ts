/** What the rail download button has to say: its title, picture, count and the facts its glyph animates. */
import { useMemo } from "react";
import { jobHasDownloadTransferStarted, type DownloadJob } from "@/downloadQueue";
import { useMusicDownloadCelebrations } from "@/hooks/useMusicDownloadCelebrations";
import {
  activeDownloadJobs,
  activeDownloadsLabel,
  averageDownloadPct,
  noneTransferStarted,
} from "@/lib/activeDownloadJobs";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { extractYouTubeVideoId, youtubeThumbnailUrl } from "@/youtubeUrl";
import { newestPendingArrival, useLibraryArrivals } from "@/components/library/libraryArrivals";
import {
  isPlaylistRunJob,
  jobThumbnailUrl,
  pendingPlaylistArrivals,
  usePlaylistArrivals,
} from "@/lib/playlistFlyTargets";
import { railQueueMode } from "./downloaderState";
import { usePlaylistArrivalLanding } from "./usePlaylistArrivalLanding";

function jobThumb(job: DownloadJob | undefined, url: string): string | null {
  const fromMeta = job?.metadata?.thumbnail?.trim();
  if (fromMeta) return fromMeta;
  const videoId = extractYouTubeVideoId(url);
  return videoId ? youtubeThumbnailUrl(videoId) : null;
}

function hasNoBytesYet(job: DownloadJob): boolean {
  if (job.status === "queued" || job.status === "paused") return true;
  return job.status === "downloading" && !jobHasDownloadTransferStarted(job);
}

/** Progress of the jobs transferring now, or of the one next in line. */
function progressFacts(activeJobs: DownloadJob[], activeJob: DownloadJob | undefined, done: boolean) {
  const running = activeDownloadJobs(activeJobs);
  const next = activeJob ? [activeJob] : [];
  const measured = running.length > 0 ? running : next;
  const pct = averageDownloadPct(measured) / 100;
  const noBytes = running.length > 1 ? noneTransferStarted(running) : next.some(hasNoBytesYet);
  return {
    pct,
    ids: measured.map((j) => j.id).join(" "),
    starts: !done && pct <= 0.01 && activeJobs.some((j) => j.status !== "paused"),
    waiting: pct < 1 && noBytes,
  };
}

function useActiveJobs() {
  const downloadJobs = useRuforgeStore((s) => s.downloadJobs);
  const celebrating = useMusicDownloadCelebrations(downloadJobs);
  const activeJobs = useMemo(
    () =>
      downloadJobs.filter(
        (j) =>
          j.status === "queued" ||
          j.status === "downloading" ||
          j.status === "paused",
      ),
    [downloadJobs],
  );
  return { activeJobs, celebrating };
}

/** Playlist videos pile up on the button as they download and stay until they fly into their card. */
function usePlaylistStack(activeJobs: DownloadJob[]) {
  usePlaylistArrivalLanding();
  const playlistGroups = usePlaylistArrivals((s) => s.groups);
  const pending = useMemo(() => pendingPlaylistArrivals(playlistGroups), [playlistGroups]);
  const runJobs = useMemo(() => activeJobs.filter(isPlaylistRunJob), [activeJobs]);
  const srcs = useMemo(() => {
    const live = runJobs.find((j) => j.status === "downloading") ?? runJobs[0];
    const all = [live ? jobThumbnailUrl(live) : null, ...pending.map((a) => a.image?.src ?? null)];
    return [...new Set(all.filter((src): src is string => Boolean(src)))];
  }, [runJobs, pending]);
  return { srcs, pendingCount: pending.length, stacked: runJobs.length > 0 || pending.length > 0 };
}

type Celebration = ReturnType<typeof useMusicDownloadCelebrations>;
type Waiting = ReturnType<typeof newestPendingArrival>;

type Facts = {
  activeJobs: DownloadJob[];
  activeJob: DownloadJob | undefined;
  celebrating: Celebration;
  waiting: Waiting;
  stack: ReturnType<typeof usePlaylistStack>;
};

function railTitle({ activeJobs, activeJob, celebrating, waiting, stack }: Facts): string {
  if (stack.stacked && activeJobs.length === 0 && celebrating == null) return "Playlist downloads";
  if (waiting) return waiting.arrival.title ?? "Download finished";
  if (celebrating?.title != null) return celebrating.title;
  const running = activeDownloadJobs(activeJobs);
  const many = running.length > 1 && celebrating == null ? activeDownloadsLabel(running, () => "") : null;
  return many ?? activeJob?.metadata?.title ?? activeJob?.title ?? "Downloading";
}

function railThumbnail({ activeJob, celebrating, waiting, stack }: Facts): string | null {
  if (stack.stacked && stack.srcs[0]) return stack.srcs[0];
  if (waiting) return waiting.arrival.thumbnail;
  return jobThumb(activeJob, celebrating?.url ?? activeJob?.url ?? "");
}

// Matches the Videos stat in Queued downloads; finished videos count only once nothing is left to download.
function railCount({ activeJobs, waiting, stack }: Facts): number {
  if (activeJobs.length) return activeJobs.length;
  return stack.stacked ? stack.pendingCount : (waiting?.count ?? 0);
}

export function useDownloadRailView() {
  const { activeJobs, celebrating } = useActiveJobs();
  const arrivals = useLibraryArrivals((s) => s.arrivals);
  // A finished download holds the chip until its card is on screen, so the flight has a chip to leave from.
  const waiting = useMemo(
    () => (activeJobs.length === 0 && celebrating == null ? newestPendingArrival(arrivals) : null),
    [activeJobs.length, celebrating, arrivals],
  );
  const stack = usePlaylistStack(activeJobs);
  const activeJob =
    activeJobs.find((j) => j.status === "downloading") ??
    activeJobs.find((j) => j.status === "queued") ??
    activeJobs[0];
  const facts: Facts = { activeJobs, activeJob, celebrating, waiting, stack };
  const held = waiting != null || stack.pendingCount > 0;
  // A cancel's hold is not work, so the quiet ending starts at once.
  const done = activeJobs.length === 0 && (held || (celebrating != null && celebrating.kind !== "cancel"));

  return {
    hasWork: activeJobs.length > 0 || celebrating != null || held,
    title: railTitle(facts),
    count: railCount(facts),
    badgeMode: railQueueMode(activeJobs, celebrating != null),
    glyph: {
      work: activeJobs.length > 0 || done,
      done,
      ...progressFacts(activeJobs, activeJob, done),
      thumbnail: railThumbnail(facts),
      stack: stack.stacked ? stack.srcs : null,
    },
  };
}
