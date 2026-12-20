import type { MediaFile } from "@/types";
import { stripYtdlpStreamSuffix } from "@/galleryDedupe";
import { pathBaseName, pathSegments } from "@/lib/pathKey";
import { extractYouTubeVideoId } from "@/youtubeUrl";
import { groupAudioByPlaylistFolder, playlistDisplayTitle } from "@/lib/downloadedMusicPlaylists";
import { artistKeyFromFile } from "./musicArtist";
import { dedupeAlbumTracks } from "./musicAlbumTracks";

function normalizeToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function fileStem(file: MediaFile): string {
  const fileName = pathBaseName(file.path);
  const dot = fileName.lastIndexOf(".");
  const stem = dot >= 0 ? fileName.slice(0, dot) : fileName;
  return stripYtdlpStreamSuffix(stem);
}

/**
 * Strip leading date stamps from an album name for display.
 * Live recordings from yt-dlp often carry a `YYYY-MM-DD: Venue Name` album tag.
 * Returns empty string (not null) so callers can do `displayAlbumName(...) || fallback`.
 */
export function displayAlbumName(raw: string | null | undefined): string {
  return (raw ?? "").trim().replace(/^\d{4}-\d{2}-\d{2}[:\s]+/, "").trim();
}

/**
 * Derive album name from the immediate parent folder of the file path.
 * Skips generic bucket folder names (music, downloads, etc.).
 */
export function albumFromFolderPath(filePath: string): string | null {
  const parts = pathSegments(filePath);
  if (parts.length >= 2) {
    const parent = parts[parts.length - 2].trim();
    if (parent && !/^(music|downloads|playlists|videos|audio)$/i.test(parent)) {
      return parent;
    }
  }
  return null;
}

function isLiveVenueAlbumString(s: string): boolean {
  if (!s) return false;
  // "Jiffy Lube Live, Bristow, VA, USA" — comma + two-letter state abbreviation
  return /,\s*[A-Z]{2}[,\s]/.test(s) || /\b(Live|Concert|Tour)\b.*,.*[A-Z]{2}/i.test(s);
}

/**
 * Resolve the best display album name for a file.
 * Applies displayAlbumName first, then falls back to the parent folder name
 * when the result is empty or looks like a live venue string.
 */
export function resolveDisplayAlbum(file: MediaFile): string {
  const raw = file.canonicalAlbum || file.album;
  const display = displayAlbumName(raw);
  if (!display || isLiveVenueAlbumString(display)) {
    const fromFolder = albumFromFolderPath(file.path);
    if (fromFolder) return fromFolder;
  }
  return display;
}

/** Collapse "(Deluxe)" / "(Remastered)" album variants in shelf grouping. */
export function normalizeAlbumShelfKey(album: string): string {
  let s = album.trim();
  // Strip leading live-recording date stamps e.g. "2012-08-11: " or "2012-08-11 "
  s = s.replace(/^\d{4}-\d{2}-\d{2}[:\s]+/, "").trim();
  // Strip trailing parenthetical suffixes e.g. "(Deluxe)", "(Remastered 2023)"
  while (/\s*\([^)]*\)\s*$/.test(s)) {
    s = s.replace(/\s*\([^)]*\)\s*$/, "").trim();
  }
  return normalizeToken(s);
}

/**
 * Stable identity for shelf dedup: YouTube id when known, else canonical/tag artist + canonical/display title.
 */
export function musicTrackIdentityKey(
  file: MediaFile,
  primaryArtist: (raw: string) => string,
): string {
  const id = file.sourceId?.trim();
  if (id) return `id:${id}`;
  const url = file.sourceUrl?.trim();
  if (url) {
    const vid = extractYouTubeVideoId(url);
    if (vid) return `id:${vid}`;
    return `url:${url.toLowerCase()}`;
  }
  const stem = fileStem(file);
  const titleRaw = file.canonicalTitle?.trim()
    || (file.name?.trim() && file.name.trim() !== stem ? file.name : stem);
  const title = normalizeToken(titleRaw);
  const artistRaw = file.canonicalArtist?.trim() || file.artist || file.albumArtist || "";
  const artist = artistRaw ? primaryArtist(artistRaw).toLowerCase() : "";
  return `song:${artist}|${title}`;
}

/** Keep the first occurrence of each logical track (preserves input order). */
export function dedupeMusicTracks(
  tracks: MediaFile[],
  primaryArtist: (raw: string) => string,
): MediaFile[] {
  const seen = new Set<string>();
  const out: MediaFile[] = [];
  for (const t of tracks) {
    const key = musicTrackIdentityKey(t, primaryArtist);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

function artistShelfKey(file: MediaFile, primaryArtist: (raw: string) => string): string {
  const raw = file.canonicalArtist?.trim() || file.artist || file.albumArtist || "";
  return raw ? primaryArtist(raw).toLowerCase() : "_unknown";
}

/** Album dedup key for shelf grouping. Uses resolved display album (with folder fallback). */
export function albumKeyFromFile(file: MediaFile): string {
  return normalizeAlbumShelfKey(resolveDisplayAlbum(file));
}

export function rawAlbumNameFromFile(file: MediaFile): string {
  return (file.canonicalAlbum ?? file.album)?.trim() ?? "";
}

export type AlbumGroup = {
  albumKey: string;
  artistKey: string;
  album: string;
  artist: string;
  tracks: MediaFile[];
};

const stampedCache = new WeakMap<MediaFile[], Set<string>>();

/**
 * yt-dlp tags every song of a downloaded YouTube playlist with the playlist title as its album.
 * When that playlist mixes artists it is a playlist, not one album per artist, so those tracks
 * never form albums. A single-artist download (a real album uploaded as a playlist) still does.
 */
function playlistStampedPaths(tracks: MediaFile[]): Set<string> {
  const cached = stampedCache.get(tracks);
  if (cached) return cached;
  const out = new Set<string>();
  for (const [folder, list] of groupAudioByPlaylistFolder(tracks)) {
    const folderAlbum = normalizeAlbumShelfKey(playlistDisplayTitle(folder, list[0]!.path));
    const stamped = list.filter((t) => normalizeAlbumShelfKey(resolveDisplayAlbum(t)) === folderAlbum);
    if (new Set(stamped.map(artistKeyFromFile)).size < 2) continue;
    for (const t of stamped) out.add(t.path);
  }
  stampedCache.set(tracks, out);
  return out;
}

/** Group tracks by artist + album; omit single-track pseudo-albums (standalone songs). */
export function buildMultiTrackAlbumGroups(
  tracks: MediaFile[],
  primaryArtist: (raw: string) => string,
): AlbumGroup[] {
  const map = new Map<string, AlbumGroup>();
  const stamped = playlistStampedPaths(tracks);
  for (const t of tracks) {
    if (stamped.has(t.path)) continue;
    const albumName = resolveDisplayAlbum(t);
    if (!albumName) continue;
    const artistKey = artistKeyFromFile(t);
    if (!artistKey) continue;
    const albumKey = normalizeAlbumShelfKey(albumName);
    const key = `${artistKey}::${albumKey}`;
    if (!map.has(key)) {
      const raw = t.canonicalArtist?.trim() || t.albumArtist || t.artist || "";
      map.set(key, {
        albumKey,
        artistKey,
        album: albumName,
        artist: raw ? primaryArtist(raw) : artistKey,
        tracks: [],
      });
    }
    map.get(key)!.tracks.push(t);
  }
  return [...map.values()]
    .map((g) => ({ ...g, tracks: dedupeAlbumTracks(g.tracks) }))
    .filter((g) => g.tracks.length >= 2);
}

export function fileHasBrowsableAlbum(
  file: MediaFile,
  tracks: MediaFile[],
): boolean {
  const albumName = resolveDisplayAlbum(file);
  if (!albumName || playlistStampedPaths(tracks).has(file.path)) return false;
  const artistKey = artistKeyFromFile(file);
  if (!artistKey) return false;
  const albumKey = normalizeAlbumShelfKey(albumName);
  let count = 0;
  for (const t of tracks) {
    if (artistKeyFromFile(t) !== artistKey) continue;
    const a = resolveDisplayAlbum(t);
    if (!a || normalizeAlbumShelfKey(a) !== albumKey) continue;
    count += 1;
    if (count >= 2) return true;
  }
  return false;
}

/**
 * Limit how many cards from one artist appear in a shelf; fills remaining slots
 * without the cap when the library is too small to hit the limit.
 */
export function diversifyTracksByArtist(
  tracks: MediaFile[],
  maxPerArtist: number,
  limit: number,
  primaryArtist: (raw: string) => string,
): MediaFile[] {
  const counts = new Map<string, number>();
  const out: MediaFile[] = [];
  const usedPaths = new Set<string>();

  for (const t of tracks) {
    if (out.length >= limit) break;
    const key = artistShelfKey(t, primaryArtist);
    const n = counts.get(key) ?? 0;
    if (n >= maxPerArtist) continue;
    counts.set(key, n + 1);
    out.push(t);
    usedPaths.add(t.path);
  }

  if (out.length < limit) {
    for (const t of tracks) {
      if (out.length >= limit) break;
      if (usedPaths.has(t.path)) continue;
      out.push(t);
      usedPaths.add(t.path);
    }
  }

  return out;
}
