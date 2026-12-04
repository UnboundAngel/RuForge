/** Folder-derived playlist names carry underscores; cards and the detail screen show spaces. */
export function playlistDisplayTitle(title: string): string {
  return title.replace(/_/g, " ");
}

const ALBUM_PREFIX_RE = /^album\s*[-:]\s+/i;

/** YouTube Music album playlists download as "Album - <name>"; the prefix marks the kind, not the name. */
export function splitAlbumTitle(title: string): { title: string; isAlbum: boolean } {
  const shown = playlistDisplayTitle(title).trim();
  const bare = shown.replace(ALBUM_PREFIX_RE, "").trim();
  return bare && bare !== shown ? { title: bare, isAlbum: true } : { title: shown, isAlbum: false };
}
