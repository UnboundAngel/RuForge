import { useMemo } from "react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { isAudioOnlyPath, bestCoverPath } from "@/mediaKind";
import { flattenGalleryScanToMediaFiles } from "@/galleryScan";
import type { MediaFile } from "@/types";
import { fileMatchesArtistKey, primaryArtist } from "../musicArtist";
import { musicTrackIdentityKey } from "../musicShelfDedup";
import { formatListenDuration, type ListenStat } from "../musicListenStats";
import type { PlayHistoryEntry } from "../musicPlayHistory";

export type MediaLookup = {
  byPath: Map<string, MediaFile>;
  byIdentity: Map<string, MediaFile>;
  audioFiles: MediaFile[];
};

export function useStatsMediaLookup(): MediaLookup {
  const entries = useRuforgeStore((s) => s.entries);
  return useMemo(() => {
    const audioFiles = flattenGalleryScanToMediaFiles(entries).filter((f) => isAudioOnlyPath(f.path));
    const byPath = new Map<string, MediaFile>();
    const byIdentity = new Map<string, MediaFile>();
    for (const f of audioFiles) {
      byPath.set(f.path, f);
      byIdentity.set(musicTrackIdentityKey(f, primaryArtist), f);
    }
    return { byPath, byIdentity, audioFiles };
  }, [entries]);
}

export function resolveStatFile(row: ListenStat | PlayHistoryEntry, lookup: MediaLookup): MediaFile | undefined {
  return lookup.byPath.get(row.path) ?? lookup.byIdentity.get(row.identityKey);
}

export function coverForStat(row: ListenStat, lookup: MediaLookup): string | null {
  const file = resolveStatFile(row, lookup);
  return file ? bestCoverPath(file) : null;
}

export function artistTracks(artistKey: string, lookup: MediaLookup): MediaFile[] {
  return lookup.audioFiles.filter((f) => fileMatchesArtistKey(f, artistKey));
}

export function statMetaLine(listenTimeSec: number, playCount: number): string {
  return `${formatListenDuration(listenTimeSec)}, ${playCount} ${playCount === 1 ? "play" : "plays"}`;
}
