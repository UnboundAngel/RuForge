import { useState } from "react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { filesForPaths } from "../add-songs/musicAddTarget";
import { MUSIC_DROP_ATTR, useMusicDragPayload, useMusicDropZone } from "../add-songs/musicPointerDrag";
import { useMusicLibraryTracks } from "../useMusicPlaylists";
import { offerMergeIntoSimilar } from "../similarPlaylist";
import { songs } from "./songCount";

/**
 * A drop that makes a new playlist: the Create button, and empty space in Your Library (rows
 * inside it win, since the closest zone takes the drop).
 */
export function useNewPlaylistDrop() {
  const libraryTracks = useMusicLibraryTracks();
  const payload = useMusicDragPayload();
  const [over, setOver] = useState(false);
  const createMusicPlaylist = useRuforgeStore((s) => s.createMusicPlaylist);
  const notify = useRuforgeStore((s) => s.notify);
  const id = useMusicDropZone({
    accepts: (p) => (p.kind === "paths" ? p.paths.length > 0 : p.collection.tracks.length > 0),
    drop: (p) => {
      const files = p.kind === "paths" ? filesForPaths(p.paths, libraryTracks) : p.collection.tracks;
      if (files.length === 0) return;
      const title = p.kind === "collection" ? p.collection.title : p.title;
      void offerMergeIntoSimilar(title ?? "", files).then((merged) => {
        if (merged) return;
        createMusicPlaylist(
          files.map((f) => f.path),
          title,
        );
        notify(`New playlist with ${songs(files.length)}`);
      });
    },
    setOver,
    label: "New playlist",
  });
  return { dragging: payload != null, over, attrs: { [MUSIC_DROP_ATTR]: id } };
}
