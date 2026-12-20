import type { DownloadJob } from "@/downloadQueue";
import { isLikelyImageUrl } from "@/lib/musicExploreTracks";
import { extractYouTubeVideoId, youtubeUrlsMatch } from "@/youtubeUrl";

export const STROKE = 2;
export const ORB_RING_OUTSET = 4;
export const ORB_SIZE = 32;
export const ORB_GAP = 8;
export const CHIP_SIZE = 36;
export const CHIP_THUMB = 28;
export const SIDEBAR_MS = 200;
export const ORB_COMPLETE_FILL_MS = 520;
export const ORB_CANCEL_POP_MS = 450;
export const CHIP_EXIT_MS = 320;

export function clampPct(value: number): number {
  return Math.min(100, Math.max(0, value));
}

export function resolveTrackThumb(thumbnail: string | null | undefined, url: string): string | null {
  const trimmed = thumbnail?.trim();
  if (trimmed && isLikelyImageUrl(trimmed)) return trimmed;
  const videoId = extractYouTubeVideoId(url);
  if (videoId) return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  return null;
}

export function jobForTrack(jobs: DownloadJob[], trackUrl: string): DownloadJob | undefined {
  const matches = jobs.filter((j) => youtubeUrlsMatch(j.url, trackUrl));
  return (
    matches.find((j) => j.status === "downloading") ??
    matches.find((j) => j.status === "queued" || j.status === "paused") ??
    matches[0]
  );
}
