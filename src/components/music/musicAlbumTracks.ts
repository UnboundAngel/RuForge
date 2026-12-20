import type { MediaFile } from "@/types";
import { pathSegments } from "@/lib/pathKey";
import { artistKeyFromFile } from "./musicArtist";

const LEADING_TRACK_NO = /^(\d{1,3})\s*[-.]\s+/;

function normalizeSongTitle(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function rawTitle(file: MediaFile): string {
  return file.canonicalTitle?.trim() || file.name.trim();
}

/** Uploads titled "Artist - Song" next to the album's own "Song" copy are the same song. */
function artistPrefixed(file: MediaFile): string | null {
  const title = rawTitle(file);
  const dash = title.indexOf(" - ");
  if (dash < 0) return null;
  const prefix = normalizeSongTitle(title.slice(0, dash));
  return prefix && prefix === normalizeSongTitle(artistKeyFromFile(file)) ? title.slice(dash + 3) : null;
}

/** Album rows already name the artist, so "Sleep Token - Granite" reads as "Granite". */
export function albumSongTitle(file: MediaFile): string {
  return artistPrefixed(file) ?? file.name;
}

function albumSongKey(file: MediaFile): string {
  return normalizeSongTitle(artistPrefixed(file) ?? rawTitle(file));
}

/** Tag number first, then the "06 - " prefix album downloads put on the file or its folder. */
export function albumTrackNo(file: MediaFile): number | null {
  if (file.trackNo != null) return file.trackNo;
  const parts = pathSegments(file.path);
  for (const name of [parts[parts.length - 1], parts[parts.length - 2]]) {
    const m = name ? LEADING_TRACK_NO.exec(name) : null;
    if (m) return Number(m[1]);
  }
  return null;
}

function preferCopy(kept: MediaFile, next: MediaFile): boolean {
  const keptPrefixed = artistPrefixed(kept) != null;
  if (keptPrefixed !== (artistPrefixed(next) != null)) return keptPrefixed;
  return kept.trackNo == null && next.trackNo != null;
}

/**
 * The same album downloaded twice (two folders, or a re-upload titled "Artist - Song") lists each
 * song once. The clean, numbered copy wins; input order holds otherwise.
 */
export function dedupeAlbumTracks(tracks: MediaFile[]): MediaFile[] {
  const byKey = new Map<string, number>();
  const out: MediaFile[] = [];
  for (const t of tracks) {
    const key = albumSongKey(t);
    const at = byKey.get(key);
    if (at === undefined) {
      byKey.set(key, out.length);
      out.push(t);
    } else if (preferCopy(out[at]!, t)) {
      out[at] = t;
    }
  }
  return out;
}

export function sortAlbumTracks(tracks: MediaFile[]): MediaFile[] {
  return [...tracks].sort((a, b) => {
    const na = albumTrackNo(a) ?? 9999;
    const nb = albumTrackNo(b) ?? 9999;
    if (na !== nb) return na - nb;
    return a.name.localeCompare(b.name);
  });
}
