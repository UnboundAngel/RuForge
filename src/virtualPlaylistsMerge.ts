import { applyDiskPlaylistMeta } from "./lib/diskPlaylistMeta";
import type { GalleryEntry, MediaFile, PlaylistCollection } from "./types";
import {
  type VirtualPlaylistRecord,
  WATCH_LATER_ID,
  ensureWatchLaterInRecords,
  isVirtualPlaylistPath,
  loadVirtualPlaylistRecords,
  virtualPlaylistPath,
} from "./virtualPlaylists";
import { pathKey } from "@/lib/pathKey";

export function stripVirtualPlaylists(entries: GalleryEntry[]): GalleryEntry[] {
  return entries.filter(
    (e) => !(e.kind === "playlist" && isVirtualPlaylistPath(e.path)),
  );
}

/** Index every media file under singles and disk playlists (case-insensitive keys). */
export function collectMediaIndex(entries: GalleryEntry[]): Map<string, MediaFile> {
  const map = new Map<string, MediaFile>();
  for (const entry of entries) {
    const files = entry.kind === "media" ? [entry] : entry.items;
    for (const file of files) {
      map.set(pathKey(file.path), file);
    }
  }
  return map;
}

function findMedia(
  index: Map<string, MediaFile>,
  path: string,
): MediaFile | undefined {
  return index.get(pathKey(path));
}

export function hydrateVirtualPlaylist(
  record: VirtualPlaylistRecord,
  mediaIndex: Map<string, MediaFile>,
): PlaylistCollection {
  const items: MediaFile[] = [];
  for (const row of record.items) {
    const file = findMedia(mediaIndex, row.path);
    if (file) items.push(file);
  }
  const thumbOverride = record.thumbnailPath
    ? findMedia(mediaIndex, record.thumbnailPath)
    : null;
  const stackThumbnailPath =
    thumbOverride?.thumbnailPath ||
    thumbOverride?.ruforgePosterPath ||
    items[0]?.thumbnailPath ||
    items[0]?.ruforgePosterPath ||
    null;
  const combinedDuration = items.reduce((sum, item) => sum + (item.duration || 0), 0);
  return {
    kind: "playlist",
    title: record.title,
    path: virtualPlaylistPath(record.id),
    itemCount: items.length,
    combinedDuration,
    stackThumbnailPath,
    items,
  };
}

/** Watch later first, then newest updated. */
export function sortVirtualRecords(
  records: VirtualPlaylistRecord[],
): VirtualPlaylistRecord[] {
  return [...records].sort((a, b) => {
    if (a.id === WATCH_LATER_ID) return -1;
    if (b.id === WATCH_LATER_ID) return 1;
    return b.updatedAt - a.updatedAt;
  });
}

export function mergeVirtualPlaylistsIntoEntries(
  entries: GalleryEntry[],
  records: VirtualPlaylistRecord[] = loadVirtualPlaylistRecords(),
): GalleryEntry[] {
  const scanned = stripVirtualPlaylists(entries);
  const mediaIndex = collectMediaIndex(scanned);
  const virtual = sortVirtualRecords(ensureWatchLaterInRecords(records)).map((r) =>
    hydrateVirtualPlaylist(r, mediaIndex),
  );
  const find = (path: string) => findMedia(mediaIndex, path);
  const disk = scanned.map((e) => (e.kind === "playlist" ? applyDiskPlaylistMeta(e, find) : e));
  return [...virtual, ...disk];
}
