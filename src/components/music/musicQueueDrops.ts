import type { MediaFile } from "@/types";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { filesForPaths } from "./add-songs/musicAddTarget";
import type { MusicDragPayload } from "./add-songs/musicPointerDrag";
import { songs } from "./library-sidebar/songCount";

/** The songs a drag carries, whether loose songs or a whole album, artist or playlist. */
export function dragFiles(p: MusicDragPayload, library: MediaFile[]): MediaFile[] {
  return p.kind === "paths" ? filesForPaths(p.paths, library) : p.collection.tracks;
}

export function playNext(files: MediaFile[]) {
  const s = useRuforgeStore.getState();
  const paths = files.map((f) => f.path);
  const moving = new Set(paths);
  const rest = s.manualQueue.filter((p) => !moving.has(p));
  // Only moving queued songs to the front adds nothing.
  s.setManualQueueOrder([...paths, ...rest], moving.size > s.manualQueue.length - rest.length);
  s.notify(files.length === 1 ? "Playing next" : `${songs(files.length)} playing next`);
}

/** Adds the songs to the end of the queue; ones already queued keep their place. */
export function addToQueue(files: MediaFile[]) {
  const s = useRuforgeStore.getState();
  const queued = new Set(s.manualQueue);
  const fresh = files.filter((f) => !queued.has(f.path));
  if (fresh.length === 0) {
    s.notify("Already in your queue");
    return;
  }
  s.setManualQueueOrder([...s.manualQueue, ...fresh.map((f) => f.path)], true);
  s.notify(fresh.length === 1 ? "Added to queue" : `${songs(fresh.length)} added to queue`);
}

export function allQueued(files: MediaFile[]): boolean {
  const queued = new Set(useRuforgeStore.getState().manualQueue);
  return files.length > 0 && files.every((f) => queued.has(f.path));
}

export function playNow(files: MediaFile[]) {
  const [first] = files;
  if (!first) return;
  useRuforgeStore.getState().playMusicQueue(first, files, null);
}
