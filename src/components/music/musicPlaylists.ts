import { mediaPathKey, mediaPathsMatch } from "@/lib/mediaPathMatch";
import { pathBaseName } from "@/lib/pathKey";
import { splitAlbumTitle } from "@/lib/playlistDisplayTitle";
import type { MediaFile } from "@/types";
import {
  isMusicPlaylistRecord,
  recordHasPath,
  type VirtualPlaylistRecord,
} from "@/virtualPlaylists";
import { primaryArtist } from "./musicArtist";

/** Music playlists, most recently touched first (matches the sidebar order). */
export function musicPlaylistRecords(records: VirtualPlaylistRecord[]): VirtualPlaylistRecord[] {
  return records
    .filter((r) => isMusicPlaylistRecord(r) && !r.dismissed)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

type ResolvedMusicPlaylist = {
  tracks: MediaFile[];
  missingPaths: string[];
};

/** Path lookup for resolving many records against one library. */
export function buildTrackPathMap(libraryTracks: MediaFile[]): Map<string, MediaFile> {
  const byKey = new Map<string, MediaFile>();
  for (const t of libraryTracks) byKey.set(mediaPathKey(t.path), t);
  return byKey;
}

/** Record order, audio only. Paths not in the library are reported so the view can offer cleanup. */
export function resolveMusicPlaylistTracks(
  record: VirtualPlaylistRecord,
  libraryTracks: MediaFile[] | Map<string, MediaFile>,
): ResolvedMusicPlaylist {
  const byKey = Array.isArray(libraryTracks) ? buildTrackPathMap(libraryTracks) : libraryTracks;
  const tracks: MediaFile[] = [];
  const missingPaths: string[] = [];
  for (const item of record.items) {
    const hit = byKey.get(mediaPathKey(item.path));
    if (hit) tracks.push(hit);
    else missingPaths.push(item.path);
  }
  return { tracks, missingPaths };
}

/**
 * The track the user set as playlist cover, if it is still in the playlist. A downloaded album
 * shares one art across its tracks, so it uses the first track's; anything else gets the mosaic.
 */
export function playlistCoverFile(
  record: VirtualPlaylistRecord,
  tracks: MediaFile[],
  library?: MediaFile[] | Map<string, MediaFile>,
): MediaFile | null {
  const thumb = record.thumbnailPath;
  if (thumb && isImagePath(thumb)) return imageCoverFile(thumb);
  // A song's art can be the cover without the song being in the playlist.
  const fromLibrary = (path: string) =>
    Array.isArray(library) ? library.find((t) => mediaPathsMatch(t.path, path)) : library?.get(mediaPathKey(path));
  const picked = thumb ? tracks.find((t) => mediaPathsMatch(t.path, thumb)) ?? fromLibrary(thumb) : undefined;
  if (picked) return picked;
  return splitAlbumTitle(record.title).isAlbum ? tracks[0] ?? null : null;
}

const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp|avif)$/i;
export const isImagePath = (path: string) => IMAGE_EXT.test(path);

/** Stands in for a track so an image file picked as cover renders through the usual cover code. */
function imageCoverFile(path: string): MediaFile {
  const name = pathBaseName(path);
  return {
    name, path, size: 0, created: 0, duration: 0, thumbnailPath: path, embeddedCoverPath: path, ruforgePosterPath: null,
    subtitlePath: null, chapters: null, downloadMetadataHint: null, sourceUrl: null, sourceId: null,
  };
}

export type PlaylistMembership = "all" | "some" | "none";

export function playlistMembership(
  record: VirtualPlaylistRecord,
  paths: string[],
): PlaylistMembership {
  if (paths.length === 0) return "none";
  let hits = 0;
  for (const p of paths) if (recordHasPath(record, p)) hits += 1;
  if (hits === 0) return "none";
  return hits === paths.length ? "all" : "some";
}

export function pathsMissingFromRecord(record: VirtualPlaylistRecord, paths: string[]): string[] {
  return paths.filter((p) => !record.items.some((i) => mediaPathsMatch(i.path, p)));
}

/** Case-insensitive match on title, artist, and album for the playlist builder search. */
export function filterTracksByQuery(tracks: MediaFile[], query: string, limit = 30): MediaFile[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const out: MediaFile[] = [];
  for (const t of tracks) {
    const hay = [t.name, t.artist ?? "", t.albumArtist ?? "", t.album ?? ""]
      .join(" ")
      .toLowerCase();
    if (hay.includes(q)) out.push(t);
    if (out.length >= limit) break;
  }
  return out;
}

export function trackArtistLabel(file: MediaFile): string {
  const raw = file.artist ?? file.albumArtist ?? "";
  return raw ? primaryArtist(raw) || raw : "";
}
