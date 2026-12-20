import type { DragEvent, PointerEvent } from "react";
import { bestCoverPath } from "@/mediaKind";
import type { MediaFile } from "@/types";
import { beginMusicPointerDrag } from "./musicPointerDrag";

export type MusicCollectionKind = "album" | "artist" | "playlist";

/** A whole album, artist or playlist dragged out of the main view onto Your Library. */
export type MusicCollection = {
  kind: MusicCollectionKind;
  title: string;
  tracks: MediaFile[];
  /** Playlist record id, so a playlist dropped on itself does nothing. */
  recordId?: string;
  /** Art for the drag card and the dialog; defaults to the first track's. */
  cover?: string | null;
  /** A cover chain, best first, whose early entries may not exist on disk (`coverPathChain`). */
  covers?: string[];
};

export const COLLECTION_KIND_LABEL: Record<MusicCollectionKind, string> = {
  album: "Album",
  artist: "Artist",
  playlist: "Playlist",
};

export const songCount = (n: number) => `${n} ${n === 1 ? "song" : "songs"}`;

function firstTrackCover(c: MusicCollection): string | null {
  for (const t of c.tracks) {
    const cover = bestCoverPath(t);
    if (cover) return cover;
  }
  return null;
}

/** One cover that exists: track art is extracted to disk, a chain's first entry may be a guess. */
export function collectionCover(c: MusicCollection): string | null {
  if (c.cover !== undefined) return c.cover;
  return firstTrackCover(c) ?? c.covers?.[0] ?? null;
}

/** Every cover worth trying, best first, for art that can fall back when one fails to load. */
function collectionCovers(c: MusicCollection): string[] {
  const all = [...(c.cover !== undefined ? [c.cover] : []), ...(c.covers ?? []), firstTrackCover(c)];
  return [...new Set(all.filter((p): p is string => !!p))];
}

/**
 * Drag props for an album, artist or playlist card or header. Pass a function when the tracks
 * are costly to gather; it runs only when a drag starts. Nothing to drag: no props.
 */
export function musicCollectionDragProps(source: MusicCollection | (() => MusicCollection | null) | null) {
  if (!source || (typeof source !== "function" && source.tracks.length === 0)) return {};
  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.button !== 0) return;
      // A header cover sits inside other draggable chrome; only the innermost drag starts.
      e.stopPropagation();
      beginMusicPointerDrag(e, () => {
        const collection = typeof source === "function" ? source() : source;
        if (!collection || collection.tracks.length === 0) return null;
        return {
          payload: { kind: "collection", collection },
          ghost: {
            title: collection.title,
            subtitle: `${COLLECTION_KIND_LABEL[collection.kind]} · ${songCount(collection.tracks.length)}`,
            cover: collectionCovers(collection)[0] ?? null,
            fallbacks: collectionCovers(collection).slice(1),
            round: collection.kind === "artist",
          },
        };
      }, false);
    },
    onDragStartCapture: (e: DragEvent) => e.preventDefault(),
  };
}
