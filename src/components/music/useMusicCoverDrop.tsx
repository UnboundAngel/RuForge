import { useRef, useState } from "react";
import { bestCoverPath } from "@/mediaKind";
import { CoverFly, type FlyState } from "@/components/playlist-detail/CoverFly";
import { MUSIC_DROP_ATTR, musicDropOrigin, useMusicDropZone, type MusicDragPayload } from "./add-songs/musicPointerDrag";
import { useMusicLibraryTracks } from "./useMusicPlaylists";
import { dragFiles } from "./musicQueueDrops";
import type { MediaFile } from "@/types";

function coverSource(p: MusicDragPayload, library: MediaFile[]): MediaFile | null {
  if (p.kind !== "paths") return null;
  return dragFiles(p, library).find((f) => bestCoverPath(f)) ?? null;
}

/**
 * Song art dropped on a playlist header cover flies from the drag card into the cover, the way a
 * video lands on a video playlist's header, and becomes the playlist's cover once it lands.
 */
export function useMusicCoverDrop(onSet: ((path: string) => void) | undefined) {
  const library = useMusicLibraryTracks();
  const target = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  const [fly, setFly] = useState<(FlyState & { path: string }) | null>(null);
  const id = useMusicDropZone({
    accepts: (p) => !!onSet && coverSource(p, library) != null,
    drop: (p) => {
      const file = coverSource(p, library);
      const src = file && bestCoverPath(file);
      if (!file || !src || !onSet) return;
      const from = musicDropOrigin();
      const to = target.current?.getBoundingClientRect();
      if (!from || !to) return onSet(file.path);
      setFly({ src, from, to: { left: to.left, top: to.top, width: to.width, height: to.height }, path: file.path });
    },
    // An image dragged in from File Explorer flies from where it was let go.
    dropImage: onSet
      ? (path, x, y) => {
          const to = target.current?.getBoundingClientRect();
          if (!to) return onSet(path);
          const from = new DOMRect(x - 32, y - 32, 64, 64);
          setFly({ src: path, from, to: { left: to.left, top: to.top, width: to.width, height: to.height }, path });
        }
      : undefined,
    setOver,
    label: "Set as cover",
  });
  const flyEl = fly ? (
    <CoverFly
      fly={fly}
      onDone={() => {
        onSet?.(fly.path);
        setFly(null);
      }}
    />
  ) : null;
  return { target, attrs: onSet ? { [MUSIC_DROP_ATTR]: id } : {}, over, flyEl };
}
