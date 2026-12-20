const PENDING_KEY = "ruforge-pending-game-tags";
/** Give up on a download that never lands (failed, cancelled, or deleted). */
export const PENDING_GAME_TAG_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type PendingGameTag = { videoId: string; gameId: string; at: number };

export function readPendingGameTags(): PendingGameTag[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PENDING_KEY) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter(
          (p): p is PendingGameTag =>
            !!p && typeof p.videoId === "string" && typeof p.gameId === "string" && typeof p.at === "number",
        )
      : [];
  } catch {
    return [];
  }
}

export function writePendingGameTags(list: PendingGameTag[]): void {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

function live(list: PendingGameTag[], now: number): PendingGameTag[] {
  return list.filter((p) => now - p.at <= PENDING_GAME_TAG_TTL_MS);
}

export function addPendingGameTag(videoId: string, gameId: string, now = Date.now()): void {
  const id = videoId.trim();
  if (!id || !gameId) return;
  const rest = live(readPendingGameTags(), now).filter((p) => p.videoId !== id);
  writePendingGameTags([...rest, { videoId: id, gameId, at: now }]);
}

/** Returns the live entry for `videoId` and removes it; expired entries are dropped on the way. */
export function takePendingGameTag(
  videoId: string | null | undefined,
  now = Date.now(),
): PendingGameTag | null {
  const id = videoId?.trim();
  const all = readPendingGameTags();
  if (!id || !all.length) return null;
  const kept = live(all, now);
  let hit: PendingGameTag | null = null;
  for (const p of kept) {
    if (p.videoId === id && (!hit || p.at >= hit.at)) hit = p;
  }
  const rest = kept.filter((p) => p.videoId !== id);
  if (rest.length !== all.length) writePendingGameTags(rest);
  return hit;
}
