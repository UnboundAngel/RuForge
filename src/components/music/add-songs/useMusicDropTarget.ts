import { useState } from "react";
import type { MusicCollection } from "./musicCollectionDrag";
import { MUSIC_DROP_ATTR, useMusicDropZone, type MusicDragMods, type MusicDragPayload, type MusicDropZone, type MusicSpring } from "./musicPointerDrag";

export type MusicPathsDrop = Extract<MusicDragPayload, { kind: "paths" }>;

/**
 * A Your Library row that takes dragged songs and whole albums, artists or playlists. `accept`
 * turns a collection away (a playlist dropped on itself) without lighting up.
 */
export function useMusicDropTarget({
  onPaths,
  onCollection,
  accept,
  label,
  spring,
}: {
  onPaths: (drop: MusicPathsDrop, mods: MusicDragMods) => void;
  onCollection: (collection: MusicCollection) => void;
  accept?: (collection: MusicCollection) => boolean;
  /** Names this row on the drag card while it is held over it. */
  label?: MusicDropZone["label"];
  /** Opens the row's page when the card rests on it. */
  spring?: MusicSpring;
}) {
  const [over, setOver] = useState(false);
  const id = useMusicDropZone({
    accepts: (p) => (p.kind === "paths" ? p.paths.length > 0 : (accept?.(p.collection) ?? true)),
    // A playlist dropped on its own row would otherwise fall through to the new playlist zone.
    blocks: (p) => p.kind === "collection" && accept?.(p.collection) === false,
    drop: (p, mods) => (p.kind === "paths" ? onPaths(p, mods) : onCollection(p.collection)),
    setOver,
    label,
    spring,
  });
  return { over, attrs: { [MUSIC_DROP_ATTR]: id } };
}
