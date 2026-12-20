import { bestCoverPath } from "@/mediaKind";
import type { MediaFile } from "@/types";
import type { VirtualPlaylistRecord } from "@/virtualPlaylists";
import { isDownloadedAlbum } from "@/lib/downloadedAlbums";
import { artistKeyFromFile, primaryArtist, rawArtistFromFile } from "./musicArtist";
import { buildTrackPathMap, playlistCoverFile, resolveMusicPlaylistTracks } from "./musicPlaylists";

export type LibrarySort = "recents" | "alphabetical" | "custom";
export type LibraryFilter = "playlists" | "artists" | null;

export const LIBRARY_SORT_LABELS: Record<LibrarySort, string> = {
  recents: "Recents",
  alphabetical: "Alphabetical",
  custom: "Custom order",
};

/** How Your Library lays out its entries; picked under View as in the sort menu. */
export type LibraryView = "list" | "compact" | "wall" | "banners";

export const LIBRARY_VIEW_LABELS: Record<LibraryView, string> = {
  list: "List",
  compact: "Compact",
  wall: "Cover wall",
  banners: "Banners",
};

const SORT_KEY = "ruforge-music-library-sort";
const VIEW_KEY = "ruforge-music-library-view";

function readChoice<T extends string>(key: string, labels: Record<T, string>, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw && raw in labels ? (raw as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeChoice(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* sort and view choices are a convenience */
  }
}

export const readLibrarySort = () => readChoice<LibrarySort>(SORT_KEY, LIBRARY_SORT_LABELS, "recents");
export const writeLibrarySort = (sort: LibrarySort) => writeChoice(SORT_KEY, sort);
export const readLibraryView = () => readChoice<LibraryView>(VIEW_KEY, LIBRARY_VIEW_LABELS, "list");
export const writeLibraryView = (view: LibraryView) => writeChoice(VIEW_KEY, view);

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

function matches(name: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  return !q || name.toLowerCase().includes(q);
}

/**
 * Custom order: playlists the user never placed (new ones) on top, newest first, then the
 * placed ones by position. Matches the old newest-first order until the first drag.
 */
export function compareCustomOrder(a: VirtualPlaylistRecord, b: VirtualPlaylistRecord): number {
  const ao = a.libraryOrder;
  const bo = b.libraryOrder;
  if (ao === undefined || bo === undefined) {
    if (ao === bo) return b.updatedAt - a.updatedAt;
    return ao === undefined ? -1 : 1;
  }
  return ao - bo;
}

/** `ids` with `dragId` moved next to `targetId`. */
export function placeId(ids: string[], dragId: string, targetId: string, where: "before" | "after"): string[] {
  if (dragId === targetId) return ids;
  const rest = ids.filter((id) => id !== dragId);
  const at = rest.indexOf(targetId);
  if (at < 0) return ids;
  rest.splice(where === "before" ? at : at + 1, 0, dragId);
  return rest;
}

export type SidebarPlaylist = {
  record: VirtualPlaylistRecord;
  title: string;
  /** Resolved audio tracks in record order. */
  tracks: MediaFile[];
  coverFile: MediaFile | null;
};

/**
 * Playlists for the sidebar: resolved against the library once, filtered by "Search in Your
 * Library", then sorted (Custom: see compareCustomOrder). Downloaded albums and folders with no
 * playable audio are hidden; user-made playlists always show, even when empty.
 */
export function sidebarPlaylists(
  records: VirtualPlaylistRecord[],
  libraryTracks: MediaFile[],
  sort: LibrarySort,
  query: string,
): SidebarPlaylist[] {
  const byKey = buildTrackPathMap(libraryTracks);
  // An empty library is a scan still loading or a drive offline, not proof the folders are gone.
  const libraryLoaded = libraryTracks.length > 0;
  const rows: SidebarPlaylist[] = [];
  for (const record of records) {
    const { tracks } = resolveMusicPlaylistTracks(record, byKey);
    if (libraryLoaded && tracks.length === 0 && record.sourceFolder) continue;
    if (isDownloadedAlbum(record, tracks)) continue;
    const title = record.title;
    if (!matches(title, query)) continue;
    rows.push({
      record,
      title,
      tracks,
      coverFile: playlistCoverFile(record, tracks, byKey),
    });
  }
  if (sort === "recents") return rows.sort((a, b) => b.record.updatedAt - a.record.updatedAt);
  if (sort === "alphabetical") return rows.sort((a, b) => collator.compare(a.title, b.title));
  return rows.sort((a, b) => compareCustomOrder(a.record, b.record));
}

export type SidebarArtist = {
  key: string;
  name: string;
  cover: string | null;
  trackCount: number;
  /** Newest `created` among the artist's tracks, for Recents. */
  latest: number;
};

/** Library artists grouped by primary artist, for the "Artists" filter chip. */
export function sidebarArtists(tracks: MediaFile[], sort: LibrarySort, query: string): SidebarArtist[] {
  const byKey = new Map<string, SidebarArtist>();
  for (const file of tracks) {
    const key = artistKeyFromFile(file);
    if (!key) continue;
    const entry = byKey.get(key);
    if (entry) {
      entry.trackCount += 1;
      entry.latest = Math.max(entry.latest, file.created || 0);
      entry.cover ??= bestCoverPath(file);
    } else {
      byKey.set(key, {
        key,
        name: primaryArtist(rawArtistFromFile(file)),
        cover: bestCoverPath(file),
        trackCount: 1,
        latest: file.created || 0,
      });
    }
  }
  const shown = [...byKey.values()].filter((a) => matches(a.name, query));
  if (sort === "alphabetical") return shown.sort((a, b) => collator.compare(a.name, b.name));
  if (sort === "recents") return shown.sort((a, b) => b.latest - a.latest);
  return shown.sort((a, b) => b.trackCount - a.trackCount || collator.compare(a.name, b.name));
}
