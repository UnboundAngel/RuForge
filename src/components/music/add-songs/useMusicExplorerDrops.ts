import { useEffect } from "react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { isInternalDrag } from "@/features/downloader/dropIntake";
import { clearFileDragProbe, fileDragProbePaths } from "./musicDroppedFiles";
import { readExplorerDrop, type ExplorerDrop } from "./musicFileDrop";
import {
  MUSIC_SPRING_MS,
  musicSpringTracker,
  musicZoneAt,
  setMusicFileDragPayload,
  type MusicDragPayload,
  type MusicDropZone,
} from "./musicPointerDrag";

const isFileDrag = (e: DragEvent) => !isInternalDrag() && !!e.dataTransfer?.types.includes("Files");

function deliver(drop: ExplorerDrop, x: number, y: number) {
  const notify = useRuforgeStore.getState().notify;
  if (drop.audio.length === 0) {
    const image = drop.images[0];
    const cover = image ? musicZoneAt(x, y, (z) => !!z.dropImage) : null;
    if (cover && image) cover.dropImage?.(image, x, y);
    else notify(image ? "Drop images on a playlist cover" : "No songs in what you dropped");
    return;
  }
  const payload: MusicDragPayload = { kind: "paths", paths: drop.audio, title: drop.folders[0]?.name };
  const zone = musicZoneAt(x, y, (z) => !!z.dropFiles || z.accepts(payload));
  if (!zone) return;
  if (zone.dropFiles?.(drop)) return;
  if (zone.accepts(payload)) zone.drop(payload, { alt: false });
}

/**
 * Files and folders dragged in from File Explorer land on the same zones as songs dragged inside
 * the app. Capture phase, so a drop a zone takes never reaches the window's link drop handler.
 */
export function useMusicExplorerDrops() {
  useEffect(() => {
    let over: MusicDropZone | null = null;
    let springTimer = 0;
    let probe: MusicDragPayload | null = null;
    const springs = musicSpringTracker();

    const setOver = (zone: MusicDropZone | null) => {
      if (zone === over) return;
      over?.setOver?.(false);
      window.clearTimeout(springTimer);
      over = zone;
      zone?.setOver?.(true);
      if (zone?.spring) springTimer = window.setTimeout(() => springs.fire(zone), MUSIC_SPRING_MS);
    };
    const end = (landed: MusicDropZone | null = null) => {
      setOver(null);
      springs.settle(landed);
      probe = null;
      clearFileDragProbe();
      setMusicFileDragPayload(null);
    };
    const zoneAt = (e: DragEvent) => {
      probe ??= { kind: "paths", paths: fileDragProbePaths() };
      const p = probe;
      return musicZoneAt(e.clientX, e.clientY, (z) => !!z.dropImage || !!z.dropFiles || z.accepts(p));
    };

    const onOver = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      const zone = zoneAt(e);
      setMusicFileDragPayload(probe);
      setOver(zone);
      if (!zone || !e.dataTransfer) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = "copy";
    };
    const onLeave = (e: DragEvent) => {
      if (isFileDrag(e) && e.relatedTarget == null) end();
    };
    const onDrop = (e: DragEvent) => {
      if (!isFileDrag(e) || !e.dataTransfer) return;
      const zone = zoneAt(e);
      end(zone);
      if (!zone) return;
      e.preventDefault();
      e.stopPropagation();
      const { clientX: x, clientY: y } = e;
      void readExplorerDrop(e.dataTransfer.files)
        .then((drop) => {
          if (drop) deliver(drop, x, y);
          else useRuforgeStore.getState().notify("Could not read the dropped files");
        })
        .catch((err) => {
          console.error(err);
          useRuforgeStore.getState().notify("Could not read the dropped files");
        });
    };

    window.addEventListener("dragenter", onOver, true);
    window.addEventListener("dragover", onOver, true);
    window.addEventListener("dragleave", onLeave, true);
    window.addEventListener("drop", onDrop, true);
    return () => {
      end();
      window.removeEventListener("dragenter", onOver, true);
      window.removeEventListener("dragover", onOver, true);
      window.removeEventListener("dragleave", onLeave, true);
      window.removeEventListener("drop", onDrop, true);
    };
  }, []);
}
