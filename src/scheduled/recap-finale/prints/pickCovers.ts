import { flattenGalleryScanToMediaFiles } from "@/galleryScan";
import { isAudioOnlyPath } from "@/mediaKind";
import { artistKeyFromFile, fileMatchesArtistKey, primaryArtist } from "@/components/music/musicArtist";
import { albumKeyFromFile, musicTrackIdentityKey } from "@/components/music/musicShelfDedup";
import type { GalleryEntry, MediaFile } from "@/types";
import type { RecapBundle } from "../types";

/** More than there are tiles, to cover for images that fail to load. */
const POOL_MAX = 100;

export type Picks = {
  first: MediaFile | null;
  artist: MediaFile | null;
  songs: (MediaFile | null)[];
  /** Other covers by the top artist. */
  more: MediaFile[];
  /** Video frames, the top channel's first. */
  videos: MediaFile[];
  /** Files that arrived on the biggest day. */
  dayFiles: MediaFile[];
  pool: MediaFile[];
};

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

function dayKey(createdSec: number): string {
  const d = new Date(createdSec * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const isFromYear = (file: MediaFile, year: number) => new Date(file.created * 1000).getFullYear() === year;

/** One cover per album, artists and channels taking turns so none of them fills the wall. */
function spread(files: MediaFile[]): MediaFile[] {
  const groups = new Map<string, MediaFile[]>();
  const albums = new Set<string>();
  for (const f of files) {
    const audio = isAudioOnlyPath(f.path);
    const album = audio ? albumKeyFromFile(f) : "";
    if (album && albums.has(album)) continue;
    albums.add(album);
    const key = audio ? artistKeyFromFile(f) : norm(f.youtube?.channel);
    const group = groups.get(key);
    if (group) group.push(f);
    else groups.set(key, [f]);
  }
  const out: MediaFile[] = [];
  for (let n = 0; out.length < POOL_MAX; n++) {
    const round = [...groups.values()].flatMap((g) => (g[n] ? [g[n]] : []));
    if (!round.length) break;
    out.push(...round);
  }
  return out.slice(0, POOL_MAX);
}

function indexSong(f: MediaFile, byKey: Map<string, MediaFile>, byTitle: Map<string, MediaFile>) {
  byKey.set(f.path, f);
  byKey.set(musicTrackIdentityKey(f, primaryArtist), f);
  const title = norm(f.canonicalTitle ?? f.name);
  if (!byTitle.has(title)) byTitle.set(title, f);
}

/** One pass over the library, filing everything the picks draw from. */
function sortLibrary(data: RecapBundle, entries: GalleryEntry[]) {
  const byKey = new Map<string, MediaFile>();
  const byTitle = new Map<string, MediaFile>();
  const artistFiles: MediaFile[] = [];
  const channelVideos: MediaFile[] = [];
  const otherVideos: MediaFile[] = [];
  const dayFiles: MediaFile[] = [];
  const thisYear: MediaFile[] = [];
  const older: MediaFile[] = [];
  const artistKey = data.topArtist && (norm(data.topArtist.key) || primaryArtist(data.topArtist.label).toLowerCase());
  const channels = new Set([data.topChannel?.key, data.topChannel?.label].map(norm).filter(Boolean));

  for (const f of flattenGalleryScanToMediaFiles(entries)) {
    (isFromYear(f, data.year) ? thisYear : older).push(f);
    if (data.biggestDay && dayKey(f.created) === data.biggestDay.date) dayFiles.push(f);
    if (!isAudioOnlyPath(f.path)) {
      (channels.has(norm(f.youtube?.channel)) ? channelVideos : otherVideos).push(f);
      continue;
    }
    indexSong(f, byKey, byTitle);
    if (artistKey && fileMatchesArtistKey(f, artistKey)) artistFiles.push(f);
  }
  return { byKey, byTitle, artistFiles, channelVideos, otherVideos, dayFiles, thisYear, older };
}

export function pickCovers(data: RecapBundle, entries: GalleryEntry[]): Picks {
  const { byKey, byTitle, artistFiles, channelVideos, otherVideos, dayFiles, thisYear, older } = sortLibrary(data, entries);
  const song = (row: { key: string; label: string } | null) =>
    row ? (byKey.get(row.key) ?? byTitle.get(norm(row.label)) ?? null) : null;
  const songs = data.topTracks.map(song);
  // The artist's most played song stands for them better than whichever file comes first.
  const byArtist = new Set(artistFiles);
  const favorite = (data.trackRanking ?? data.topTracks).map(song).find((f) => f && byArtist.has(f));
  const artist = favorite ?? artistFiles[0] ?? null;

  return {
    first: song(data.firstSong),
    artist,
    songs,
    more: spread(artistFiles).filter((f) => f !== artist).slice(0, 4),
    videos: [...channelVideos.slice(0, 12), ...spread(otherVideos)].slice(0, 12),
    dayFiles: dayFiles.slice(0, 24),
    pool: [...spread(thisYear), ...spread(older)].slice(0, POOL_MAX),
  };
}
