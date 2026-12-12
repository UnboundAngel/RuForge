import { albumGroups, artistGroups, byArtist, byRecent, byTitle, isAudio, isVideo, type Group } from "../../library";
import type { CompanionItem, LibrarySection, LibrarySort } from "../../types";

export type GroupSection = "albums" | "artists";
export type ItemSection = Exclude<LibrarySection, GroupSection>;

export const SECTION_LABEL: Record<LibrarySection, string> = {
  songs: "Songs",
  albums: "Albums",
  artists: "Artists",
  videos: "Videos",
  saved: "On this phone",
};

export const isGroupSection = (s: LibrarySection): s is GroupSection => s === "albums" || s === "artists";

const SORTS: Record<LibrarySection, LibrarySort[]> = {
  songs: ["recent", "title", "artist"],
  videos: ["recent", "title", "artist"],
  saved: ["recent", "title", "artist"],
  albums: ["recent", "title", "artist"],
  artists: ["recent", "title"],
};

/** The saved sort is shared by every section; Artists has no artist order, so it reads that one as A to Z. */
function sortFor(section: LibrarySection, sort: LibrarySort): LibrarySort {
  return SORTS[section].includes(sort) ? sort : "title";
}

export function nextSort(section: LibrarySection, sort: LibrarySort): LibrarySort {
  const list = SORTS[section];
  return list[(list.indexOf(sortFor(section, sort)) + 1) % list.length]!;
}

export function sortLabel(section: LibrarySection, sort: LibrarySort): string {
  const s = sortFor(section, sort);
  if (s === "recent") return "Recently added";
  if (s === "artist") return "Artist";
  return section === "artists" ? "Alphabetical" : "Title";
}

function sortItems(pool: CompanionItem[], sort: LibrarySort): CompanionItem[] {
  if (sort === "title") return byTitle(pool);
  if (sort === "artist") return byArtist(pool);
  return byRecent(pool);
}

function sortGroups(groups: Group[], sort: LibrarySort): Group[] {
  if (sort === "title") return [...groups].sort((a, b) => a.title.localeCompare(b.title));
  if (sort === "artist") return [...groups].sort((a, b) => a.subtitle.localeCompare(b.subtitle) || a.title.localeCompare(b.title));
  const newest = new Map(groups.map((g) => [g.key, g.items.reduce((n, i) => Math.max(n, i.addedAt ?? 0), 0)]));
  return [...groups].sort((a, b) => newest.get(b.key)! - newest.get(a.key)!);
}

export function sectionItems(section: ItemSection, items: CompanionItem[], sort: LibrarySort, saved: ReadonlySet<string>): CompanionItem[] {
  const pool = section === "saved" ? items.filter((i) => saved.has(i.id)) : items.filter(section === "videos" ? isVideo : isAudio);
  return sortItems(pool, sort);
}

/** Albums and artists only gather songs this phone can play, so a group never opens onto dead rows. */
function playableGroups(section: GroupSection, items: CompanionItem[], playsHere: (i: CompanionItem) => boolean): Group[] {
  const audio = byRecent(items.filter((i) => isAudio(i) && playsHere(i)));
  return section === "albums" ? albumGroups(audio) : artistGroups(audio);
}

export function sectionGroups(section: GroupSection, items: CompanionItem[], sort: LibrarySort, playsHere: (i: CompanionItem) => boolean): Group[] {
  return sortGroups(playableGroups(section, items, playsHere), sortFor(section, sort));
}

export type RecentEntry = { key: string; group: Group; item?: undefined } | { key: string; item: CompanionItem; group?: undefined };

/** Apple Music's Recently Added: a song from a multi-track release shows as its album, once; loose songs show on their own. */
function recentlyAdded(recentAudio: CompanionItem[], albums: Group[], limit: number): RecentEntry[] {
  const albumOf = new Map<string, Group>();
  for (const g of albums) for (const i of g.items) albumOf.set(i.id, g);
  const seen = new Set<string>();
  const out: RecentEntry[] = [];
  for (const item of recentAudio) {
    if (out.length >= limit) break;
    const group = albumOf.get(item.id);
    if (!group) out.push({ key: item.id, item });
    else if (!seen.has(group.key)) {
      seen.add(group.key);
      out.push({ key: group.key, group });
    }
  }
  return out;
}

export type RootData = { counts: Record<LibrarySection, number>; recent: RecentEntry[]; recentSongs: CompanionItem[] };

const RECENT_LIMIT = 10;

export function rootData(items: CompanionItem[], saved: ReadonlySet<string>, playsHere: (i: CompanionItem) => boolean): RootData {
  const audio = items.filter(isAudio);
  const recentSongs = byRecent(audio.filter(playsHere));
  const albums = albumGroups(recentSongs);
  return {
    counts: {
      songs: audio.length,
      albums: albums.length,
      artists: artistGroups(recentSongs).length,
      videos: items.length - audio.length,
      saved: items.filter((i) => saved.has(i.id)).length,
    },
    recent: recentlyAdded(recentSongs, albums, RECENT_LIMIT),
    recentSongs,
  };
}
