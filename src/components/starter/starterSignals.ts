import { WATCH_LATER_ID, type VirtualPlaylistRecord } from "@/virtualPlaylists";

/** A playlist the user made, video or music; not Watch later, downloaded-folder mirrors or a game's own list. */
export function hasUserPlaylist(records: readonly VirtualPlaylistRecord[]): boolean {
  return records.some((r) => !r.system && r.id !== WATCH_LATER_ID && !r.sourceFolder && !r.gameId && !r.dismissed);
}

export function hasFinishedDownload(jobs: readonly { status: string }[]): boolean {
  return jobs.some((j) => j.status === "completed");
}
