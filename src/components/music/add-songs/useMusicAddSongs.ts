import { useCallback, useState } from "react";
import type { MediaFile } from "@/types";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { addTargetTitle, pathsAlreadyIn, type MusicAddTarget } from "./musicAddTarget";
import { songCount, type MusicCollection } from "./musicCollectionDrag";

export type MusicAddRequest = { target: MusicAddTarget; collection: MusicCollection; already: Set<string> };

/**
 * Adding songs to Your Library rows. Songs dropped on their own go straight in; a whole
 * album, artist or playlist opens the add-all-or-choose dialog first.
 */
export function useMusicAddSongs() {
  const addToVirtualPlaylist = useRuforgeStore((s) => s.addToVirtualPlaylist);
  const toggleMusicLike = useRuforgeStore((s) => s.toggleMusicLike);
  const notify = useRuforgeStore((s) => s.notify);
  const [request, setRequest] = useState<MusicAddRequest | null>(null);

  const add = useCallback(
    (target: MusicAddTarget, files: MediaFile[]) => {
      const title = addTargetTitle(target);
      const already = pathsAlreadyIn(target, files);
      const fresh = files.filter((f) => !already.has(f.path));
      if (fresh.length === 0) {
        notify(`Already in ${title}`);
        return;
      }
      if (target.kind === "liked") fresh.forEach((f) => toggleMusicLike(f));
      else addToVirtualPlaylist(target.record.id, fresh.map((f) => f.path));
      notify(fresh.length === 1 ? `Added to ${title}` : `Added ${songCount(fresh.length)} to ${title}`);
    },
    [addToVirtualPlaylist, toggleMusicLike, notify],
  );

  const ask = useCallback(
    (target: MusicAddTarget, collection: MusicCollection) => {
      const already = pathsAlreadyIn(target, collection.tracks);
      if (already.size >= collection.tracks.length) {
        notify(`Already in ${addTargetTitle(target)}`);
        return;
      }
      setRequest({ target, collection, already });
    },
    [notify],
  );

  return { add, ask, request, close: useCallback(() => setRequest(null), []) };
}
