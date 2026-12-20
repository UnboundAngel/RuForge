import { formatDuration } from "@/components/downloader/downloaderFormat";
import { formatAge } from "@/components/library/youtubeFeed";
import type { MediaFile } from "../../../types";

export const nextUpTitle = (item: MediaFile) => item.name.replace(/_/g, " ").replace(/\.[^/.]+$/, "");

/**
 * Cards read `channel · 3 weeks ago` (local files with no sidecar fall back to when they were added).
 * The playing item reads `channel · 12:04`; its age is not what you glance at it for.
 */
export function nextUpMeta(item: MediaFile, nowPlaying = false): string {
  const parts: string[] = [];
  const channel = item.youtube?.channel?.trim();
  if (channel) parts.push(channel);
  if (nowPlaying) {
    if (item.duration > 0) parts.push(formatDuration(item.duration));
  } else if (item.youtube?.publishedAt) {
    parts.push(formatAge(item.youtube.publishedAt));
  } else if (item.created > 0) {
    parts.push(`added ${formatAge(item.created)}`);
  }
  return parts.join(" · ");
}
