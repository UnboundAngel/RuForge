// Mix uploads number and time-stamp their chapters ("03. 1:24 Artist - Song"); the list already
// shows both, so they are stripped before the artist split.
const LEADING_NOISE = /^\s*(?:\d{1,2}:\d{2}(?::\d{2})?\s*[-–|.]?\s*|\(?\d{1,3}[.)]\s+|#\d+\s+)/;
// ‐-― is the Unicode dash block, so typographic dashes in titles split too.
const ARTIST_SEPARATOR = /\s+[-‐-―|]\s+/;

/** "Artist - Song" chapter names split into a title and a muted artist line. */
export function splitChapterTitle(raw: string): { title: string; artist: string | null } {
  const clean = raw.replace(LEADING_NOISE, "").trim() || raw.trim();
  const sep = ARTIST_SEPARATOR.exec(clean);
  if (!sep) return { title: clean, artist: null };
  const artist = clean.slice(0, sep.index).trim();
  const title = clean.slice(sep.index + sep[0].length).trim();
  if (!artist || !title) return { title: clean, artist: null };
  return { title, artist };
}

/** How far through [start, end) the playhead is, clamped to 0..1. */
export function partProgress(time: number, start: number, end: number): number {
  if (end <= start) return time >= start ? 1 : 0;
  return Math.min(1, Math.max(0, (time - start) / (end - start)));
}
