import { useState, type DragEvent, type PointerEvent } from "react";
import { beginMusicPointerDrag, MUSIC_DROP_ATTR, useMusicDropZone } from "@/components/music/add-songs/musicPointerDrag";
import { bestCoverPath } from "@/mediaKind";
import { videoKey, type LibraryTag } from "@/lib/libraryTags";
import { tagVideo, useLibraryTags } from "@/lib/libraryTagsStore";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { MediaFile } from "@/types";

function hasTag(file: MediaFile, tagId: string): boolean {
  return (useLibraryTags.getState().videos[videoKey(file)] ?? []).some((r) => r.tagId === tagId);
}

/** Pointer props that let a library video card be dragged onto a tag. */
export function videoTagDragProps(file: MediaFile, title: string, subtitle: string) {
  return {
    onPointerDown: (e: PointerEvent) =>
      beginMusicPointerDrag(e, () => ({
        payload: { kind: "videos", files: [file] },
        ghost: { title, subtitle, cover: bestCoverPath(file) },
      })),
    // Thumbnails would start a native image drag and steal the pointer.
    onDragStartCapture: (e: DragEvent) => e.preventDefault(),
  };
}

/** Makes an element a drop target that tags the videos dropped on it; `over` lights it up. */
export function useTagDropZone(tag: LibraryTag) {
  const [over, setOver] = useState(false);
  const id = useMusicDropZone({
    accepts: () => false,
    drop: () => {},
    setOver,
    takeVideos: (files) => files.length > 0,
    videoLabel: (files) => (files.every((f) => hasTag(f, tag.id)) ? `Already tagged ${tag.name}` : `Tag ${tag.name}`),
    dropVideos: (files) => {
      const fresh = files.filter((f) => !hasTag(f, tag.id));
      if (!fresh.length) return;
      for (const f of fresh) tagVideo(f, tag.id);
      const where = tag.hidden ? ", now only on its tag page" : "";
      useRuforgeStore.getState().notify(`Tagged ${tag.name}${where}`);
    },
  });
  return { over, dropProps: { [MUSIC_DROP_ATTR]: id } };
}
