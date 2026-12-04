import type { MediaFile } from "../types";
import type { VirtualPlaylistRecord } from "../virtualPlaylists";
import { normalizeAlbumShelfKey, rawAlbumNameFromFile } from "../components/music/musicShelfDedup";
import { splitAlbumTitle } from "./playlistDisplayTitle";
import {
  playlistSidecarLocationFromTrackPath,
  readPlaylistDownloadSidecar,
  type PlaylistSidecarRead,
} from "./playlistDownloadSidecar";

/** YouTube Music album and single releases are auto-generated lists with this id prefix. */
const RELEASE_LIST_RE = /[?&]list=OLAK5uy_/i;

export function sidecarIsAlbum(sidecar: Pick<PlaylistSidecarRead, "listUrl" | "playlistKind">): boolean {
  return sidecar.playlistKind === "album" || RELEASE_LIST_RE.test(sidecar.listUrl ?? "");
}

/**
 * A downloaded album rather than a playlist. Order of trust: the folder's sidecar (stamped as
 * `album`), the "Album - " title prefix, then for folders with no sidecar, tags: most tracks
 * carry the folder's name as their album.
 */
export function isDownloadedAlbum(record: VirtualPlaylistRecord, tracks: MediaFile[]): boolean {
  if (!record.sourceFolder) return false;
  if (record.album !== undefined) return record.album;
  if (splitAlbumTitle(record.title).isAlbum) return true;
  if (tracks.length < 2) return false;
  const key = normalizeAlbumShelfKey(record.title);
  if (!key) return false;
  const tagged = tracks.filter((t) => normalizeAlbumShelfKey(rawAlbumNameFromFile(t)) === key).length;
  return tagged / tracks.length >= 0.8;
}

// Folders with no sidecar stay unstamped; this keeps them from being read again every scan.
const checked = new Set<string>();

/**
 * Reads the sidecar of each downloaded music playlist not stamped yet and returns the records
 * with `album` set, or null when nothing changed.
 */
export async function stampDownloadedAlbums(
  records: VirtualPlaylistRecord[],
): Promise<VirtualPlaylistRecord[] | null> {
  const stamps = new Map<string, boolean>();
  await Promise.all(
    records.map(async (r) => {
      if (r.kind !== "music" || !r.sourceFolder || r.album !== undefined || r.dismissed) return;
      if (checked.has(r.sourceFolder)) return;
      checked.add(r.sourceFolder);
      const first = r.items[0]?.path;
      const location = first ? playlistSidecarLocationFromTrackPath(first) : null;
      if (!location) return;
      const sidecar = await readPlaylistDownloadSidecar(location.outputDir, location.folderName).catch(() => null);
      if (sidecar) stamps.set(r.id, sidecarIsAlbum(sidecar));
    }),
  );
  if (stamps.size === 0) return null;
  return records.map((r) => (stamps.has(r.id) ? { ...r, album: stamps.get(r.id)! } : r));
}
