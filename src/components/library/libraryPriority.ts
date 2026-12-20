import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";
import { isVideoWatched, playbackPosKey, readFurthestPlaybackSec } from "@/playbackStorage";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { mediaPathKey } from "@/lib/mediaPathMatch";
import type { GalleryEntry, MediaFile } from "@/types";

type PriorityPayload = { ready: boolean; complete: boolean; entries: GalleryEntry[] };

type PriorityState = { files: MediaFile[] };

/**
 * First-run only: the handful of files Rust builds before the full walk (most played, newest,
 * and the videos left half watched). Kept out of the main `entries` so cleanup, backfills and
 * playlist sync never see a partial library.
 */
export const useLibraryPriority = keepAcrossHmr(import.meta.hot, () => create<PriorityState>(() => ({ files: [] })));

const IN_PROGRESS_HINT_CAP = 24;
const POS_PREFIX = playbackPosKey("");

function inProgressVideoPaths(): string[] {
  const out: { path: string; at: number }[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith(POS_PREFIX)) continue;
    const path = key.slice(POS_PREFIX.length);
    const at = readFurthestPlaybackSec(path);
    if (at <= 0.5 || isVideoWatched(path, 0)) continue;
    out.push({ path, at });
  }
  // localStorage has no write time, so the furthest position stands in for how invested the user is.
  return out
    .sort((a, b) => b.at - a.at)
    .slice(0, IN_PROGRESS_HINT_CAP)
    .map((x) => x.path);
}

async function pull(): Promise<void> {
  if (useRuforgeStore.getState().galleryDesktopReady) return;
  const res = await invoke<PriorityPayload>("get_library_priority");
  if (res.complete || !res.ready) return;
  const seen = new Set<string>();
  const files: MediaFile[] = [];
  for (const entry of res.entries) {
    for (const file of entry.kind === "media" ? [entry] : entry.items) {
      const key = mediaPathKey(file.path);
      if (seen.has(key)) continue;
      seen.add(key);
      files.push(file);
    }
  }
  useLibraryPriority.setState({ files });
}

let started = false;

/** Main window only. Idempotent; tears itself down once the full library lands. */
export function startLibraryPriority(): void {
  if (started || useRuforgeStore.getState().galleryDesktopReady) return;
  started = true;
  const unlisten = listen("library-priority-ready", () => {
    void pull().catch(() => {});
  });
  void pull().catch(() => {});
  const hints = inProgressVideoPaths();
  if (hints.length) void invoke("library_priority_add", { paths: hints }).catch(() => {});
  const unsub = useRuforgeStore.subscribe((s) => {
    if (!s.galleryDesktopReady) return;
    unsub();
    void unlisten.then((fn) => fn());
    useLibraryPriority.setState({ files: [] });
  });
}
