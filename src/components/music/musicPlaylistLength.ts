/** Spotify-style total: "2 hr 45 min" for long lists, "23 min 12 sec" for short ones. */
export function formatPlaylistLength(seconds: number): string {
  const s = Math.round(seconds);
  const [hr, min, sec] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60];
  if (hr > 0) return `${hr} hr ${min} min`;
  if (min > 0) return sec > 0 ? `${min} min ${sec} sec` : `${min} min`;
  return `${sec} sec`;
}
