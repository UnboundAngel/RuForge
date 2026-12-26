import type { FeedVideo } from "@/components/library/youtubeFeed";
import { normGameText } from "../lib/scopeStillApplies";
import type { WatchlistUpload } from "@/watchlist/types";
import { toFeedVideo } from "@/watchlist/watchlistSelectors";
import { reviveThumbnails } from "@/youtubeUrl";

export type NetworkShelfId = "guides" | "new";
export type ShelfId = NetworkShelfId | "followed";

export const NEW_SHELF_DAYS = 7;
export const NEW_SHELF_MIN = 4;
/**
 * YouTube results `sp`: Sort by Upload date + Upload date: This week.
 * Verified with yt-dlp against Minecraft (combined of `CAI=` and `EgQIAhAB`).
 */
export const NEW_SHELF_RESULTS_SP = "CAISBAgCEAE";
/**
 * YouTube results `sp`: Sort by Upload date + Upload date: This month.
 * Verified with yt-dlp against Minecraft (combined of `CAI=` and `EgQIBBAB`).
 */
export const NEW_SHELF_MONTH_RESULTS_SP = "CAISBAgEEAE";

/**
 * Dropped from Guides and New shelves only (never typed search). Matched
 * case-insensitively as whole words or phrases in the video title.
 */
export const SHELF_TITLE_BLOCKLIST = [
  "executor",
  "free robux",
  "robux generator",
  "hacked client",
  "keyless script",
] as const;

/** Search results give relative dates like "3 days ago", so the week edge is fuzzy by up to a day. */
const DAY_SEC = 86_400;

const BLOCKLIST_RES = SHELF_TITLE_BLOCKLIST.map((phrase) => {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  return new RegExp(`\\b${escaped}\\b`, "i");
});

/** True when the title contains a blocked word or phrase as a whole match. */
export function titleIsBlocked(title: string): boolean {
  return BLOCKLIST_RES.some((re) => re.test(title));
}

/** Guides / New only. Apply before cross-shelf dedupe and before the 8-card slice. */
export function filterBlockedShelfTitles(items: FeedVideo[]): FeedVideo[] {
  return items.filter((v) => !titleIsBlocked(v.title));
}

/**
 * Keep items inside the window. When every hit is undated, keep them as-is so the
 * shelf can degrade to "Latest" instead of vanishing.
 */
export function publishedWithin(items: FeedVideo[], days: number, nowSec = Math.floor(Date.now() / 1000)): FeedVideo[] {
  if (items.length > 0 && items.every((v) => v.timestamp == null)) return items;
  const floor = nowSec - days * DAY_SEC;
  return items.filter((v) => v.timestamp != null && v.timestamp >= floor);
}

/** Week fetch after blocklist: widen with a month search when sparse (not for undated Latest). */
export function shouldWidenNewShelf(weekItems: FeedVideo[]): boolean {
  if (weekItems.length > 0 && weekItems.every((v) => v.timestamp == null)) return false;
  return weekItems.length < NEW_SHELF_MIN;
}

/** First-seen wins on videoId; keeps upload-date order (no view sort). */
export function mergeNewShelfFetches(weekItems: FeedVideo[], monthItems: FeedVideo[]): FeedVideo[] {
  const seen = new Set<string>();
  const merged: FeedVideo[] = [];
  for (const v of [...weekItems, ...monthItems]) {
    if (seen.has(v.videoId)) continue;
    seen.add(v.videoId);
    merged.push(v);
  }
  return merged;
}

export function newShelfTitle(items: FeedVideo[], nowSec = Math.floor(Date.now() / 1000)): string {
  if (items.length > 0 && items.every((v) => v.timestamp == null)) return "Latest";
  if (items.length < NEW_SHELF_MIN) return "New this month";
  const weekFloor = nowSec - NEW_SHELF_DAYS * DAY_SEC;
  if (items.some((v) => v.timestamp != null && v.timestamp < weekFloor)) return "New this month";
  return "New this week";
}

/** Merge parallel searches; first win on videoId. Sort by views when any hit carries a count. */
export function mergeShelfVideos(batches: FeedVideo[][]): FeedVideo[] {
  const seen = new Set<string>();
  const merged: FeedVideo[] = [];
  for (const batch of batches) {
    for (const v of batch) {
      if (seen.has(v.videoId)) continue;
      seen.add(v.videoId);
      merged.push(v);
    }
  }
  if (!merged.some((v) => v.viewCount != null)) return merged;
  return [...merged].sort((a, b) => (b.viewCount ?? 0) - (a.viewCount ?? 0));
}

/** The watchlist only stores uploads, not tags, so the title naming the game is the only signal. */
export function followedForGame(uploads: readonly WatchlistUpload[], gameName: string): FeedVideo[] {
  const name = normGameText(gameName);
  if (!name) return [];
  return uploads
    .filter((u) => u.liveStatus === "none" && normGameText(u.title).includes(name))
    .map(toFeedVideo);
}

/** First shelf to claim a video keeps it; later shelves lose the repeat. */
export function dedupeShelves<K extends string>(shelves: { id: K; items: FeedVideo[] }[]): { id: K; items: FeedVideo[] }[] {
  const seen = new Set<string>();
  return shelves.map(({ id, items }) => ({
    id,
    items: items.filter((v) => !seen.has(v.videoId) && (seen.add(v.videoId), true)),
  }));
}

const CACHE_PREFIX = "ruforge-game-shelf-v3:";
/** Search picks for a game barely move within an afternoon; older than this refreshes behind the stale copy. */
export const SHELF_TTL_MS = 6 * 60 * 60 * 1000;

export type CachedShelf = { at: number; items: FeedVideo[] };

export function readCachedShelf(gameId: string, shelf: NetworkShelfId): CachedShelf | null {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${gameId}:${shelf}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw, reviveThumbnails) as CachedShelf;
    if (!Array.isArray(parsed.items) || typeof parsed.at !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeCachedShelf(gameId: string, shelf: NetworkShelfId, items: FeedVideo[], nowMs = Date.now()): void {
  try {
    localStorage.setItem(`${CACHE_PREFIX}${gameId}:${shelf}`, JSON.stringify({ at: nowMs, items } satisfies CachedShelf));
  } catch {
    /* A full quota only costs a refetch next time. */
  }
}
