const baseName = (path: string) => (path.split(/[\\/]/).pop() ?? path).toLowerCase();

/**
 * Pairs missing playlist songs with dropped files of the same file name. A name that appears
 * twice on either side is skipped, since guessing would point a song at the wrong file.
 */
export function matchMovedSongs(missing: string[], dropped: string[]): Map<string, string> {
  const byName = new Map<string, string | null>();
  for (const path of dropped) {
    const name = baseName(path);
    byName.set(name, byName.has(name) ? null : path);
  }
  const missingCount = new Map<string, number>();
  for (const path of missing) missingCount.set(baseName(path), (missingCount.get(baseName(path)) ?? 0) + 1);
  const moves = new Map<string, string>();
  for (const path of missing) {
    const to = byName.get(baseName(path));
    if (to && missingCount.get(baseName(path)) === 1) moves.set(path, to);
  }
  return moves;
}
