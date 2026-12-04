import type { MediaFile } from "@/types";
import type { VirtualPlaylistRecord } from "@/virtualPlaylists";
import { mediaPathKey } from "@/lib/mediaPathMatch";
import { isTrackLiked } from "../musicLikedTracks";
import { droppedFileFor } from "./musicDroppedFiles";

/** Where dropped songs land: a playlist, or Liked Songs (which likes them). */
export type MusicAddTarget = { kind: "playlist"; record: VirtualPlaylistRecord } | { kind: "liked" };

export function addTargetTitle(target: MusicAddTarget): string {
  return target.kind === "liked" ? "Liked Songs" : target.record.title;
}

// Labels and accepts run these on every zone the drag card crosses, so lookups are indexed once
// per library array and per playlist record instead of scanned per path.
const libraryIndex = new WeakMap<MediaFile[], Map<string, MediaFile>>();
const recordIndex = new WeakMap<VirtualPlaylistRecord, Set<string>>();

/** Normalized paths of a playlist's items. */
export function recordPathKeys(record: VirtualPlaylistRecord): Set<string> {
  let keys = recordIndex.get(record);
  if (!keys) {
    keys = new Set(record.items.map((i) => mediaPathKey(i.path)));
    recordIndex.set(record, keys);
  }
  return keys;
}

/** Paths of `tracks` already in the target. */
export function pathsAlreadyIn(target: MusicAddTarget, tracks: MediaFile[]): Set<string> {
  const keys = target.kind === "playlist" ? recordPathKeys(target.record) : null;
  const have = new Set<string>();
  for (const t of tracks) {
    if (keys ? keys.has(mediaPathKey(t.path)) : isTrackLiked(t)) have.add(t.path);
  }
  return have;
}

/** Library files for dragged paths, in drag order. */
export function filesForPaths(paths: string[], library: MediaFile[]): MediaFile[] {
  let index = libraryIndex.get(library);
  if (!index) {
    index = new Map(library.map((f) => [mediaPathKey(f.path), f]));
    libraryIndex.set(library, index);
  }
  const out: MediaFile[] = [];
  for (const p of paths) {
    const file = index.get(mediaPathKey(p)) ?? droppedFileFor(p);
    if (file) out.push(file);
  }
  return out;
}
