import type { MediaFile } from "@/types";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { MusicCollection } from "../add-songs/musicCollectionDrag";
import { addTargetTitle, filesForPaths, pathsAlreadyIn, type MusicAddTarget } from "../add-songs/musicAddTarget";
import type { MusicDragMods, MusicDragPayload } from "../add-songs/musicPointerDrag";
import type { MusicPathsDrop } from "../add-songs/useMusicDropTarget";
import { useMusicAddSongs } from "../add-songs/useMusicAddSongs";
import { songs } from "./songCount";

/** Alt held over another playlist: the songs leave the one they came from. */
function movesFrom(target: MusicAddTarget, p: MusicDragPayload, mods: MusicDragMods): string | null {
  if (!mods.alt || p.kind !== "paths" || !p.fromPlaylistId || target.kind !== "playlist") return null;
  return p.fromPlaylistId === target.record.id ? null : p.fromPlaylistId;
}

/** What the drag card says over a Your Library row. */
export function libraryDropLabel(
  target: MusicAddTarget,
  p: MusicDragPayload,
  mods: MusicDragMods,
  library: MediaFile[],
): string {
  const title = addTargetTitle(target);
  if (movesFrom(target, p, mods)) return `Move to ${title}`;
  const tracks = p.kind === "paths" ? filesForPaths(p.paths, library) : p.collection.tracks;
  const already = pathsAlreadyIn(target, tracks).size;
  if (tracks.length > 0 && already >= tracks.length) return `Already in ${title}`;
  if (already > 0) return `Add ${tracks.length - already} new to ${title}`;
  return `Add to ${title}`;
}

/** Drop handlers and labels for Your Library rows, plus the add dialog they share. */
export function useLibraryRowDrops(library: MediaFile[]) {
  const adding = useMusicAddSongs();
  const addToVirtualPlaylist = useRuforgeStore((s) => s.addToVirtualPlaylist);
  const removePaths = useRuforgeStore((s) => s.removePathsFromVirtualPlaylist);
  const notify = useRuforgeStore((s) => s.notify);

  const dropOn = (target: MusicAddTarget, open: () => void) => ({
    onDropPaths: (drop: MusicPathsDrop, mods: MusicDragMods) => {
      const files = filesForPaths(drop.paths, library);
      const from = movesFrom(target, drop, mods);
      if (!from || target.kind !== "playlist") {
        adding.add(target, files);
        return;
      }
      // Playlists hold links to the files, so a move only rewrites the two lists.
      addToVirtualPlaylist(target.record.id, files.map((f) => f.path));
      removePaths(from, drop.paths);
      notify(files.length === 1 ? `Moved to ${target.record.title}` : `Moved ${songs(files.length)} to ${target.record.title}`);
    },
    onDropCollection: (collection: MusicCollection) => adding.ask(target, collection),
    label: (p: MusicDragPayload, mods: MusicDragMods) => libraryDropLabel(target, p, mods, library),
    spring: () => {
      const back = useRuforgeStore.getState().musicDetail;
      open();
      return () => useRuforgeStore.setState({ musicDetail: back });
    },
  });

  return { adding, dropOn };
}
