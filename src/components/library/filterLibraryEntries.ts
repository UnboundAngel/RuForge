import type { GalleryEntry, MediaFile } from "../../types";
import type { GalleryFilter } from "../../store/types";
import { getWatchProgress, isVideoWatched } from "../../playbackStorage";
import {
  WATCH_LATER_ID,
  isVirtualPlaylistPath,
  virtualPlaylistPath,
} from "../../virtualPlaylists";
import { flattenToMediaEntries } from "./flattenPlaylistFiles";

export function isInProgressFile(file: MediaFile): boolean {
  const progress = getWatchProgress(file.path, file.duration);
  return progress > 0 && !isVideoWatched(file.path, file.duration);
}

/** Library view order: Watch later first, then other virtual playlists, then newest first. */
export function filterLibraryEntries(
  libraryEntries: GalleryEntry[],
  searchQuery: string,
  filter: GalleryFilter,
): GalleryEntry[] {
  const q = searchQuery.toLowerCase().trim();
  const progressView = filter === "in-progress" || filter === "watched";
  const source: GalleryEntry[] = progressView ? flattenToMediaEntries(libraryEntries) : libraryEntries;
  const matched = source.filter((entry) => {
    const title = entry.kind === "media" ? entry.name : entry.title;
    if (q && !title.toLowerCase().includes(q)) return false;
    if (filter === "all") return entry.kind === "media";
    if (filter === "playlists") return entry.kind === "playlist";
    if (entry.kind === "playlist") return false;
    const file = entry as MediaFile;
    if (filter === "in-progress") return isInProgressFile(file);
    if (filter === "watched") return isVideoWatched(file.path, file.duration);
    return true;
  });

  return [...matched].sort((a, b) => {
    if (a.kind === "playlist" && b.kind === "playlist") {
      const aWatch = a.path === virtualPlaylistPath(WATCH_LATER_ID);
      const bWatch = b.path === virtualPlaylistPath(WATCH_LATER_ID);
      if (aWatch && !bWatch) return -1;
      if (!aWatch && bWatch) return 1;
      if (isVirtualPlaylistPath(a.path) && !isVirtualPlaylistPath(b.path)) return -1;
      if (!isVirtualPlaylistPath(a.path) && isVirtualPlaylistPath(b.path)) return 1;
    }
    const timeA = a.kind === "media" ? a.created : a.items[0]?.created || 0;
    const timeB = b.kind === "media" ? b.created : b.items[0]?.created || 0;
    return timeB - timeA;
  });
}
