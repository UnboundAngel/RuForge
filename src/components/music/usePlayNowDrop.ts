import { useState } from "react";
import { MUSIC_DROP_ATTR, useMusicDropZone } from "./add-songs/musicPointerDrag";
import { useMusicLibraryTracks } from "./useMusicPlaylists";
import { dragFiles, playNow } from "./musicQueueDrops";

/** Makes the player bar a drop target that plays whatever lands on it right away. */
export function usePlayNowDrop() {
  const library = useMusicLibraryTracks();
  const [over, setOver] = useState(false);
  const id = useMusicDropZone({
    accepts: (p) => dragFiles(p, library).length > 0,
    drop: (p) => playNow(dragFiles(p, library)),
    setOver,
    label: () => "Play now",
  });
  return { attrs: { [MUSIC_DROP_ATTR]: id }, over };
}
