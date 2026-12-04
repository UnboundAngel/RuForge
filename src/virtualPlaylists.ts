import { applyDiskPlaylistMeta } from "./lib/diskPlaylistMeta";
import { mediaPathsMatch } from "./lib/mediaPathMatch";
import type { GalleryEntry, MediaFile, PlaylistCollection } from "./types";

export const WATCH_LATER_ID = "watch-later";
export const VIRTUAL_PLAYLIST_PATH_PREFIX = "virtual:";
export const VIRTUAL_PLAYLISTS_LS_KEY = "ruforge-virtual-playlists";

export type VirtualPlaylistItem = {
  path: string;
  addedAt: number;
  /** `musicTrackIdentityKey` of the file when it was last seen, so a rescan can find it after a move. */
  identityKey?: string;
};

/** Music playlists live in the Music sidebar; video (default) stays in the main library. */
export type VirtualPlaylistKind = "video" | "music";

export type VirtualPlaylistRecord = {
  id: string;
  title: string;
  items: VirtualPlaylistItem[];
  thumbnailPath?: string | null;
  updatedAt: number;
  system?: boolean;
  kind?: VirtualPlaylistKind;
  description?: string;
  /** The game this video playlist belongs to, so its game page can find it. */
  gameId?: string;
  /** Music only: the `Playlists/<folder>` download this playlist mirrors (lowercased folder name). */
  sourceFolder?: string;
  /** Music only: a deleted downloaded playlist, kept so the next scan does not recreate it. */
  dismissed?: boolean;
  /** Music only: position in Your Library's Custom order, set the first time the user drags. */
  libraryOrder?: number;
  /** Music only: the download is an album release (read from its sidecar), kept out of Your Library. */
  album?: boolean;
};

export const PLAYLIST_DESCRIPTION_MAX = 300;

export const DEFAULT_MUSIC_PLAYLIST_TITLE = "My Playlist";

export function virtualPlaylistPath(id: string): string {
  return `${VIRTUAL_PLAYLIST_PATH_PREFIX}${id}`;
}

export function parseVirtualPlaylistId(path: string): string | null {
  if (!path.startsWith(VIRTUAL_PLAYLIST_PATH_PREFIX)) return null;
  const id = path.slice(VIRTUAL_PLAYLIST_PATH_PREFIX.length);
  return id.length > 0 ? id : null;
}

export function isVirtualPlaylistPath(path: string): boolean {
  return parseVirtualPlaylistId(path) !== null;
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `pl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function watchLaterRecord(): VirtualPlaylistRecord {
  return {
    id: WATCH_LATER_ID,
    title: "Watch later",
    items: [],
    thumbnailPath: null,
    updatedAt: Date.now(),
    system: true,
  };
}

/** Last saved records, so edits keep working when localStorage is blocked or reset mid-session. */
let memoryRecords: VirtualPlaylistRecord[] | null = null;
/** False after a failed write (quota): the stored key is older than `memoryRecords`. */
let localIsCurrent = true;

export function virtualPlaylistsLocalIsCurrent(): boolean {
  return localIsCurrent;
}

export function loadVirtualPlaylistRecords(): VirtualPlaylistRecord[] {
  if (memoryRecords && !localIsCurrent) return memoryRecords;
  try {
    const raw = localStorage.getItem(VIRTUAL_PLAYLISTS_LS_KEY);
    if (!raw) return memoryRecords ?? [watchLaterRecord()];
    const parsed = JSON.parse(raw) as VirtualPlaylistRecord[];
    if (!Array.isArray(parsed)) return memoryRecords ?? [watchLaterRecord()];
    return ensureWatchLaterInRecords(parsed.map(normalizeRecord).filter(Boolean) as VirtualPlaylistRecord[]);
  } catch {
    return memoryRecords ?? [watchLaterRecord()];
  }
}

export function normalizeRecord(raw: VirtualPlaylistRecord): VirtualPlaylistRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  if (!id) return null;
  const title =
    typeof raw.title === "string" && raw.title.trim()
      ? raw.title.trim()
      : id === WATCH_LATER_ID
        ? "Watch later"
        : "Playlist";
  const items: VirtualPlaylistItem[] = Array.isArray(raw.items)
    ? raw.items
        .map((item) => {
          if (!item || typeof item !== "object") return null;
          const path = typeof item.path === "string" ? item.path : "";
          if (!path) return null;
          const addedAt =
            typeof item.addedAt === "number" && Number.isFinite(item.addedAt)
              ? item.addedAt
              : Date.now();
          const identityKey =
            typeof item.identityKey === "string" && item.identityKey ? item.identityKey : undefined;
          return identityKey ? { path, addedAt, identityKey } : { path, addedAt };
        })
        .filter(Boolean) as VirtualPlaylistItem[]
    : [];
  const description =
    typeof raw.description === "string" ? raw.description.trim().slice(0, PLAYLIST_DESCRIPTION_MAX) : "";
  const kind: VirtualPlaylistKind = raw.kind === "music" && id !== WATCH_LATER_ID ? "music" : "video";
  const gameId =
    kind === "video" && id !== WATCH_LATER_ID && typeof raw.gameId === "string" && raw.gameId.trim()
      ? raw.gameId.trim()
      : "";
  const sourceFolder =
    kind === "music" && typeof raw.sourceFolder === "string" && raw.sourceFolder.trim()
      ? raw.sourceFolder.trim()
      : "";
  return {
    id,
    title,
    ...(description ? { description } : {}),
    ...(gameId ? { gameId } : {}),
    ...(sourceFolder ? { sourceFolder } : {}),
    ...(sourceFolder && raw.dismissed === true ? { dismissed: true } : {}),
    ...(kind === "music" && Number.isFinite(raw.libraryOrder) ? { libraryOrder: raw.libraryOrder } : {}),
    ...(sourceFolder && typeof raw.album === "boolean" ? { album: raw.album } : {}),
    items,
    thumbnailPath:
      typeof raw.thumbnailPath === "string" && raw.thumbnailPath
        ? raw.thumbnailPath
        : null,
    updatedAt:
      typeof raw.updatedAt === "number" && Number.isFinite(raw.updatedAt)
        ? raw.updatedAt
        : Date.now(),
    system: raw.system === true || id === WATCH_LATER_ID,
    kind,
  };
}

type PersistHook = (records: VirtualPlaylistRecord[]) => void;
let persistHook: PersistHook | null = null;

/** Main window registers the app-data file writer here; localStorage stays the synchronous cache. */
export function setVirtualPlaylistsPersistHook(hook: PersistHook | null): void {
  persistHook = hook;
}

/** localStorage only; the app-data file is written through the persist hook. */
export function writeVirtualPlaylistsLocal(records: VirtualPlaylistRecord[]): VirtualPlaylistRecord[] {
  const next = ensureWatchLaterInRecords(records);
  memoryRecords = next;
  try {
    localStorage.setItem(VIRTUAL_PLAYLISTS_LS_KEY, JSON.stringify(next));
    localIsCurrent = true;
  } catch {
    // storage unavailable; memory and the file copy still hold it
    localIsCurrent = false;
  }
  return next;
}

export function saveVirtualPlaylistRecords(records: VirtualPlaylistRecord[]): void {
  const next = writeVirtualPlaylistsLocal(records);
  persistHook?.(next);
}

export function ensureWatchLaterInRecords(
  records: VirtualPlaylistRecord[],
): VirtualPlaylistRecord[] {
  const has = records.some((r) => r.id === WATCH_LATER_ID);
  if (has) {
    return records.map((r) =>
      r.id === WATCH_LATER_ID ? { ...r, system: true, title: r.title || "Watch later" } : r,
    );
  }
  return [watchLaterRecord(), ...records];
}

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
      map.set(file.path.replace(/\//g, "\\").toLowerCase(), file);
    }
  }
  return map;
}

function findMedia(
  index: Map<string, MediaFile>,
  path: string,
): MediaFile | undefined {
  return index.get(path.replace(/\//g, "\\").toLowerCase());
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

function updateRecord(
  records: VirtualPlaylistRecord[],
  id: string,
  mut: (r: VirtualPlaylistRecord) => VirtualPlaylistRecord,
): VirtualPlaylistRecord[] {
  return records.map((r) => (r.id === id ? mut(r) : r));
}

export function createVirtualPlaylistRecord(
  title: string,
  seedPaths: string[] = [],
  now = Date.now(),
  kind: VirtualPlaylistKind = "video",
  gameId?: string,
): VirtualPlaylistRecord {
  const seen = new Set<string>();
  const items: VirtualPlaylistItem[] = [];
  for (const path of seedPaths) {
    const key = path.replace(/\//g, "\\").toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ path, addedAt: now });
  }
  return {
    id: newId(),
    title: title.trim() || "Playlist",
    items,
    thumbnailPath: null,
    updatedAt: now,
    system: false,
    kind,
    ...(kind === "video" && gameId ? { gameId } : {}),
  };
}

/** Next free "My Playlist #N", counting every record so names never collide across kinds. */
export function nextDefaultPlaylistTitle(records: VirtualPlaylistRecord[]): string {
  const pattern = new RegExp(`^${DEFAULT_MUSIC_PLAYLIST_TITLE} #(\\d+)$`);
  let max = 0;
  for (const r of records) {
    const hit = pattern.exec(r.title.trim());
    if (hit) max = Math.max(max, Number(hit[1]));
  }
  return `${DEFAULT_MUSIC_PLAYLIST_TITLE} #${max + 1}`;
}

export function isMusicPlaylistRecord(record: VirtualPlaylistRecord): boolean {
  return record.kind === "music";
}

/**
 * The music playlist an import with this name should join, matched case- and space-insensitively.
 * The newest wins if several share the name.
 */
export function findMusicPlaylistByTitle(
  records: VirtualPlaylistRecord[],
  title: string,
): VirtualPlaylistRecord | null {
  const key = title.trim().replace(/\s+/g, " ").toLowerCase();
  if (!key) return null;
  let best: VirtualPlaylistRecord | null = null;
  for (const r of records) {
    if (!isMusicPlaylistRecord(r) || r.dismissed) continue;
    if (r.title.trim().replace(/\s+/g, " ").toLowerCase() !== key) continue;
    if (!best || r.updatedAt > best.updatedAt) best = r;
  }
  return best;
}

export function recordHasPath(record: VirtualPlaylistRecord, path: string): boolean {
  return record.items.some((i) => mediaPathsMatch(i.path, path));
}

export function addPathsToRecord(
  record: VirtualPlaylistRecord,
  paths: string[],
  now = Date.now(),
): VirtualPlaylistRecord {
  const items = [...record.items];
  let changed = false;
  for (const path of paths) {
    if (items.some((i) => mediaPathsMatch(i.path, path))) continue;
    items.push({ path, addedAt: now });
    changed = true;
  }
  if (!changed) return record;
  return { ...record, items, updatedAt: now };
}

export function removePathFromRecord(
  record: VirtualPlaylistRecord,
  path: string,
  now = Date.now(),
): VirtualPlaylistRecord {
  const items = record.items.filter((i) => !mediaPathsMatch(i.path, path));
  if (items.length === record.items.length) return record;
  const thumbnailPath =
    record.thumbnailPath && mediaPathsMatch(record.thumbnailPath, path)
      ? null
      : record.thumbnailPath;
  return { ...record, items, thumbnailPath, updatedAt: now };
}

export function removePathFromAllRecords(
  records: VirtualPlaylistRecord[],
  path: string,
): VirtualPlaylistRecord[] {
  return records.map((r) => removePathFromRecord(r, path));
}

export function reorderRecordItems(
  record: VirtualPlaylistRecord,
  fromIndex: number,
  toIndex: number,
  now = Date.now(),
): VirtualPlaylistRecord {
  if (fromIndex === toIndex) return record;
  if (fromIndex < 0 || fromIndex >= record.items.length) return record;
  if (toIndex < 0 || toIndex >= record.items.length) return record;
  const items = [...record.items];
  const [row] = items.splice(fromIndex, 1);
  if (!row) return record;
  items.splice(toIndex, 0, row);
  return { ...record, items, updatedAt: now };
}

/**
 * Path-based reorder so callers working from a filtered or hydrated list never index into
 * rows they cannot see (missing files stay in the record until the user removes them).
 */
export function reorderRecordByPath(
  record: VirtualPlaylistRecord,
  fromPath: string,
  toPath: string,
  now = Date.now(),
): VirtualPlaylistRecord {
  const fromIndex = record.items.findIndex((i) => mediaPathsMatch(i.path, fromPath));
  const toIndex = record.items.findIndex((i) => mediaPathsMatch(i.path, toPath));
  if (fromIndex < 0 || toIndex < 0) return record;
  return reorderRecordItems(record, fromIndex, toIndex, now);
}

export function moveRecordItem(
  record: VirtualPlaylistRecord,
  path: string,
  where: "top" | "bottom",
  now = Date.now(),
): VirtualPlaylistRecord {
  const fromIndex = record.items.findIndex((i) => mediaPathsMatch(i.path, path));
  if (fromIndex < 0) return record;
  const toIndex = where === "top" ? 0 : record.items.length - 1;
  return reorderRecordItems(record, fromIndex, toIndex, now);
}

export function setRecordThumbnail(
  record: VirtualPlaylistRecord,
  path: string | null,
  now = Date.now(),
): VirtualPlaylistRecord {
  return { ...record, thumbnailPath: path, updatedAt: now };
}

export function mutateVirtualRecords(
  mutator: (records: VirtualPlaylistRecord[]) => VirtualPlaylistRecord[],
): VirtualPlaylistRecord[] {
  const next = ensureWatchLaterInRecords(mutator(loadVirtualPlaylistRecords()));
  saveVirtualPlaylistRecords(next);
  return next;
}

export function getVirtualRecord(
  id: string,
  records: VirtualPlaylistRecord[] = loadVirtualPlaylistRecords(),
): VirtualPlaylistRecord | undefined {
  return records.find((r) => r.id === id);
}

export function pathInWatchLater(
  path: string,
  records: VirtualPlaylistRecord[] = loadVirtualPlaylistRecords(),
): boolean {
  const wl = records.find((r) => r.id === WATCH_LATER_ID);
  return Boolean(wl?.items.some((i) => mediaPathsMatch(i.path, path)));
}

export function setRecordDetails(
  record: VirtualPlaylistRecord,
  details: { title: string; description: string },
  now = Date.now(),
): VirtualPlaylistRecord {
  const title = details.title.trim() || record.title;
  const description = details.description.trim().slice(0, PLAYLIST_DESCRIPTION_MAX);
  if (title === record.title && description === (record.description ?? "")) return record;
  const next: VirtualPlaylistRecord = { ...record, title, updatedAt: now };
  if (description) next.description = description;
  else delete next.description;
  return next;
}

export { updateRecord };
