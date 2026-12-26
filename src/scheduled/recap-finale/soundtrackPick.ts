const MAX_SEC = 600;

type Track = { path: string; duration: number };

/** Keeps the ranking, best first. A duration of 0 is unknown and gets checked once loaded. */
export function usableSongs<T extends Track>(songs: (T | null)[], bad: ReadonlySet<string>): T[] {
  const seen = new Set(bad);
  return songs.filter((song): song is T => {
    if (!song || seen.has(song.path) || song.duration > MAX_SEC) return false;
    seen.add(song.path);
    return true;
  });
}

export const tooLong = (seconds: number) => seconds > MAX_SEC;

/** One song for the whole recap: the top artist's favorite or another of theirs, else the best ranked, else the first. */
export function recapSong<T extends Track>(
  picks: { first: T | null; artist: T | null; more?: T[]; songs: (T | null)[] },
  bad: ReadonlySet<string>,
): T | null {
  return usableSongs([picks.artist, ...(picks.more ?? []), ...picks.songs, picks.first], bad)[0] ?? null;
}

const WINDOW_SEC = 20;
const OUTRO_SEC = 30;
/** Also covers the 3 s each short-term reading looks back over. */
const LEAD_SEC = 2;

/** Where to start to hear the loudest stretch, from a loudness profile's curve. Null for silence. */
export function loudestStart(shortTerm: number[], step: number): number | null {
  if (!shortTerm.some((tenths) => tenths > -500)) return null;
  const power = shortTerm.map((tenths) => 10 ** (tenths / 100));
  const size = Math.round(WINDOW_SEC / step);
  const end = power.length - Math.round(OUTRO_SEC / step);
  let sum = 0;
  let best = 0;
  let at = 0;
  for (let i = 0; i < end; i++) {
    sum += power[i]!;
    if (i >= size) sum -= power[i - size]!;
    // The margin keeps the earliest of equally loud windows despite rounding drift.
    if (i >= size - 1 && sum > best * 1.001) {
      best = sum;
      at = i - size + 1;
    }
  }
  return Math.max(0, at * step - LEAD_SEC);
}
