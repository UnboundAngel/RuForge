import type { DownloadJob } from "../../downloadQueue";
import type { ProgressPayload } from "../../types";
import { youtubeUrlsMatch } from "../../youtubeUrl";
import type { RuforgeStore } from "../ruforgeStoreTypes";

/** Legacy hero bindings mirror `focusedJobId` when that job is downloading. */
/** Clear downloader hero fields when they still show a URL that just finished or was removed. */
const HERO_CLEAR_FIELDS = {
  url: "",
  urlSourceHint: null,
  videoInfo: null,
  videoInfoUrl: null,
  videoInfoPreferredQuality: null,
  metadataError: null,
} as const;

export function heroClearPatchForUrl(
  state: Pick<RuforgeStore, "url">,
  matchUrl: string | undefined,
): Partial<typeof HERO_CLEAR_FIELDS> {
  if (!matchUrl?.trim()) return {};
  const heroUrl = state.url.trim();
  if (!heroUrl || !youtubeUrlsMatch(heroUrl, matchUrl)) return {};
  return { ...HERO_CLEAR_FIELDS };
}

/** Drop bar + hero metadata when the URL is no longer represented in the queue. */
export function heroClearWhenUrlNotInQueue(
  state: Pick<RuforgeStore, "url">,
  jobs: DownloadJob[],
): Partial<typeof HERO_CLEAR_FIELDS> {
  const heroUrl = state.url.trim();
  if (!heroUrl.startsWith("http")) return {};
  if (jobs.some((j) => youtubeUrlsMatch(j.url, heroUrl))) return {};
  return { ...HERO_CLEAR_FIELDS };
}

function heroMirrorPatchFromEnqueueMeta(
  meta:
    | {
        mirrorHeroUrl?: boolean;
        heroUrlSourceHint?: "explorer";
      }
    | undefined,
  urlTrim: string,
): Partial<Pick<RuforgeStore, "url" | "urlSourceHint">> {
  if (!meta?.mirrorHeroUrl) return {};
  return {
    url: urlTrim,
    urlSourceHint: meta.heroUrlSourceHint ?? "explorer",
  };
}

/** Explorer add mirrors URL into hero; focus the new row so Download tab is not blank. */
export function heroEnqueueUiPatch(
  meta:
    | {
        mirrorHeroUrl?: boolean;
        heroUrlSourceHint?: "explorer";
      }
    | undefined,
  urlTrim: string,
  downloadJobs: DownloadJob[],
): Partial<
  Pick<RuforgeStore, "url" | "urlSourceHint" | "focusedJobId"> & {
    downloading: boolean;
    progress: ProgressPayload | null;
    activeDownloadJobId: string | null;
  }
> {
  const mirror = heroMirrorPatchFromEnqueueMeta(meta, urlTrim);
  if (!meta?.mirrorHeroUrl) return mirror;
  const job = downloadJobs.find(
    (j) =>
      youtubeUrlsMatch(j.url, urlTrim) &&
      j.status !== "completed" &&
      j.status !== "failed" &&
      j.status !== "skipped" &&
      j.status !== "timed_out",
  );
  const focusedJobId = job?.id ?? null;
  return {
    ...mirror,
    focusedJobId,
    ...syncLegacyDownloaderUi(downloadJobs, focusedJobId),
  };
}

export function syncLegacyDownloaderUi(
  jobs: DownloadJob[],
  focusedJobId: string | null,
): {
  downloading: boolean;
  progress: ProgressPayload | null;
  activeDownloadJobId: string | null;
} {
  if (!focusedJobId) {
    return { downloading: false, progress: null, activeDownloadJobId: null };
  }
  const j = jobs.find((x) => x.id === focusedJobId);
  if (!j || j.status !== "downloading") {
    return { downloading: false, progress: null, activeDownloadJobId: focusedJobId };
  }
  return {
    downloading: true,
    progress: j.progress,
    activeDownloadJobId: focusedJobId,
  };
}

export function resolveFocusAfterMutation(
  jobs: DownloadJob[],
  prevFocus: string | null,
): string | null {
  const downloading = jobs.filter((j) => j.status === "downloading");
  if (downloading.length > 0) {
    if (prevFocus && downloading.some((j) => j.id === prevFocus)) {
      return prevFocus;
    }
    return downloading[0]!.id;
  }
  if (prevFocus) {
    const j = jobs.find((x) => x.id === prevFocus);
    if (
      j &&
      j.status !== "completed" &&
      j.status !== "failed" &&
      j.status !== "skipped" &&
      j.status !== "timed_out"
    ) {
      return prevFocus;
    }
  }
  return (
    jobs.find((j) => j.status === "queued" || j.status === "paused")?.id ?? null
  );
}
