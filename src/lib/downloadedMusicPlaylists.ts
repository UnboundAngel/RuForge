import { isAudioOnlyPath, isVideoPath } from "../mediaKind";
import type { GalleryEntry, MediaFile } from "../types";
import { stampSavedVideoIdentities } from "./playlistSession/videoIdentities";
import {
  createVirtualPlaylistRecord,
  loadVirtualPlaylistRecords,
  saveVirtualPlaylistRecords,
  type VirtualPlaylistRecord,
} from "../virtualPlaylists";
import { collectMediaIndex } from "../virtualPlaylistsMerge";
import { pathKey as filePathKey, toSlashes } from "@/lib/pathKey";

const FOLDER_RE = /\/Playlists\/([^/]+)\//i;

/** Folder name, case-folded only where the path's own file system ignores case. */
export function playlistFolderKey(path: string): string | null {
  const match = toSlashes(filePathKey(path)).match(FOLDER_RE);
  return match ? match[1]! : null;
}

export function playlistDisplayTitle(folderKey: string, samplePath: string): string {
  const match = toSlashes(samplePath).match(FOLDER_RE);
  const title = (match ? match[1]! : folderKey).replace(/_/g, " ").trim();
  return title || folderKey;
}

function sortTracksForPlaylist(tracks: MediaFile[]): MediaFile[] {
  return [...tracks].sort((a, b) => {
    const ia = a.playlistIndex ?? 9999;
    const ib = b.playlistIndex ?? 9999;
    if (ia !== ib) return ia - ib;
    return a.path.localeCompare(b.path, undefined, { numeric: true, sensitivity: "base" });
  });
}

/** Audio tracks grouped by their `Playlists/<folder>` download, in playlist order. */
export function groupAudioByPlaylistFolder(tracks: MediaFile[]): Map<string, MediaFile[]> {
  const map = new Map<string, MediaFile[]>();
  for (const t of tracks) {
    const key = playlistFolderKey(t.path);
    if (!key) continue;
    const list = map.get(key);
    if (list) list.push(t);
    else map.set(key, [t]);
  }
  for (const [key, list] of map) map.set(key, sortTracksForPlaylist(list));
  return map;
}

const pathKey = (path: string) => filePathKey(path);

/** yt-dlp leaves `name.f140.m4a` streams next to a video until it merges them. */
const UNMERGED_STREAM_RE = /\.f\d+\.[a-z0-9]+$/i;

/** Playlist folders where video files are at least as common as audio: video downloads, not albums. */
function videoPlaylistFolders(library: MediaFile[], audio: Map<string, MediaFile[]>): Set<string> {
  const videos = new Map<string, number>();
  for (const f of library) {
    const key = isVideoPath(f.path) ? playlistFolderKey(f.path) : null;
    if (key) videos.set(key, (videos.get(key) ?? 0) + 1);
  }
  const out = new Set<string>();
  for (const [key, count] of videos) if (count >= (audio.get(key)?.length ?? 0)) out.add(key);
  return out;
}

/**
 * Each downloaded YouTube playlist of songs gets a Music playlist, created once and topped up as
 * new tracks land. `library` is every scanned media file, not just audio, so a folder of videos
 * is recognised and skipped. Never removes items: an offline drive or partial scan must not empty it.
 * A deleted one stays a tombstone (`dismissed`) so the next scan does not bring it back.
 */
export function syncDownloadedMusicPlaylists(
  records: VirtualPlaylistRecord[],
  library: MediaFile[],
  now = Date.now(),
): { records: VirtualPlaylistRecord[]; changed: boolean } {
  const groups = groupAudioByPlaylistFolder(
    library.filter((f) => isAudioOnlyPath(f.path) && !UNMERGED_STREAM_RE.test(f.path)),
  );
  if (groups.size === 0) return { records, changed: false };
  const videoFolders = videoPlaylistFolders(library, groups);
  const byFolder = new Map<string, VirtualPlaylistRecord>();
  for (const r of records) if (r.kind === "music" && r.sourceFolder) byFolder.set(r.sourceFolder, r);

  let changed = false;
  const added: VirtualPlaylistRecord[] = [];
  const updated = new Map<string, VirtualPlaylistRecord>();
  for (const [folder, tracks] of groups) {
    if (tracks.length < 2 || videoFolders.has(folder)) continue;
    const existing = byFolder.get(folder);
    if (!existing) {
      const record = createVirtualPlaylistRecord(
        playlistDisplayTitle(folder, tracks[0]!.path),
        tracks.map((t) => t.path),
        Math.max(...tracks.map((t) => t.created)) * 1000 || now,
        "music",
      );
      added.push({ ...record, sourceFolder: folder });
      changed = true;
      continue;
    }
    if (existing.dismissed) continue;
    const have = new Set(existing.items.map((i) => pathKey(i.path)));
    const fresh = tracks.filter((t) => !have.has(pathKey(t.path)));
    if (fresh.length === 0) continue;
    updated.set(existing.id, {
      ...existing,
      items: [...existing.items, ...fresh.map((t) => ({ path: t.path, addedAt: now }))],
      updatedAt: now,
    });
    changed = true;
  }
  if (!changed) return { records, changed: false };
  return { records: [...records.map((r) => updated.get(r.id) ?? r), ...added], changed: true };
}

/** Stamps video identities and syncs downloaded playlists, saving when something changed. */
export function stampAndSyncSavedPlaylists(
  disk: GalleryEntry[],
  stale: VirtualPlaylistRecord[],
): VirtualPlaylistRecord[] {
  const records = stampSavedVideoIdentities(disk, stale);
  const library = [...collectMediaIndex(disk).values()];
  const result = syncDownloadedMusicPlaylists(records, library);
  if (result.changed) saveVirtualPlaylistRecords(result.records);
  scheduleAlbumStamps();
  return result.changed ? loadVirtualPlaylistRecords() : records;
}

/** Sidecars are read off disk, so album stamps land after the scan and refresh the lists. */
function scheduleAlbumStamps(): void {
  // Dynamic: downloadedAlbums reads album tags through a module that imports this one.
  void import("./downloadedAlbums")
    .then((m) => m.stampDownloadedAlbums(loadVirtualPlaylistRecords()))
    .then(async (next) => {
      if (!next) return;
      saveVirtualPlaylistRecords(next);
      const { useRuforgeStore } = await import("../store/ruforgeStore");
      useRuforgeStore.getState().refreshVirtualPlaylists();
    })
    .catch((e) => console.warn("album stamp failed", e));
}

/** Delete: a downloaded playlist leaves a tombstone, any other record is removed. */
export function removeRecordForDelete(
  records: VirtualPlaylistRecord[],
  id: string,
): VirtualPlaylistRecord[] {
  return records.flatMap((r) => {
    if (r.id !== id) return [r];
    if (!r.sourceFolder) return [];
    return [{ ...r, items: [], dismissed: true, updatedAt: Date.now() }];
  });
}
