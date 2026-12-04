import type { VirtualPlaylistRecord } from "@/virtualPlaylists";

/** The music playlist that last had a song added, by any route (drag, menu, shortcut). */
export function lastMusicPlaylist(records: VirtualPlaylistRecord[]): VirtualPlaylistRecord | null {
  let best: VirtualPlaylistRecord | null = null;
  let bestAt = -1;
  for (const r of records) {
    if (r.kind !== "music" || r.dismissed || r.album || r.system) continue;
    for (const item of r.items) {
      if (item.addedAt > bestAt) {
        bestAt = item.addedAt;
        best = r;
      }
    }
  }
  return best;
}
