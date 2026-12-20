import type { MediaFile } from "@/types";
import { mediaPathKey } from "@/lib/mediaPathMatch";
import { pathBaseName } from "@/lib/pathKey";

const PROBE_PATH = "\u0000rf-file-drop-probe";

// Dropped songs stay unknown to the library until its rescan lands; these stand in until then.
const pending = new Map<string, MediaFile>();

/** A bare MediaFile for a path the library has not indexed; `cover` makes it render as art. */
export function stubMediaFile(path: string, cover: string | null = null): MediaFile {
  return {
    name: pathBaseName(path), path, size: 0, created: 0, duration: 0,
    thumbnailPath: cover, embeddedCoverPath: cover, ruforgePosterPath: null, subtitlePath: null, chapters: null,
    downloadMetadataHint: null, sourceUrl: null, sourceId: null,
  };
}

export function droppedFileFor(path: string): MediaFile | undefined {
  return pending.get(mediaPathKey(path));
}

export function setDroppedFiles(paths: string[]) {
  pending.clear();
  for (const p of paths) pending.set(mediaPathKey(p), stubMediaFile(p));
}

/**
 * While files hover, drop zones are asked about a stand-in song, since the browser keeps the
 * real names hidden until the drop.
 */
export function fileDragProbePaths(): string[] {
  pending.set(mediaPathKey(PROBE_PATH), stubMediaFile(PROBE_PATH));
  return [PROBE_PATH];
}

export function clearFileDragProbe() {
  pending.delete(mediaPathKey(PROBE_PATH));
}
