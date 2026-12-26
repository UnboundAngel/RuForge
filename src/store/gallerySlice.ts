import type { StateCreator } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import type { GalleryEntry, MediaFile, PlaylistCollection } from "../types";
import {
  noteGalleryFetchStart,
  runEnsureGalleryOnViewMount,
  tryJoinColdGalleryFetch,
} from "./galleryColdFetch";
import { ensurePostersForFiles, filesMissingPoster } from "../posterBackfill";
import {
  removePathFromGalleryEntries,
  upsertMediaIntoGalleryEntries,
} from "../galleryEntries";
import {
  ensureScrubSpritesForFiles,
  topNScrubBackfillCandidates,
} from "../scrubSpriteBackfill";
import { mediaPathsMatch } from "../lib/mediaPathMatch";
import { maybeRecordDailyLibrarySnapshot } from "../lib/activityLog";
import { forgetMissingLocalImages } from "../lib/localImageSrc";
import { mutateVirtualRecords, removePathFromAllRecords } from "../virtualPlaylists";
import { mergeVirtualPlaylistsIntoEntries } from "../virtualPlaylistsMerge";
import type { ActiveTab } from "./types";
import type { GallerySlice, RuforgeStore } from "./ruforgeStoreTypes";
import { syncVirtualPlaylistsIntoState } from "./virtualPlaylistSlice";

/** Monotonic token: only the latest `fetchEntries` run may write `entries` or clear `galleryLoading`. */
let galleryFetchToken = 0;
/** Token of the latest `fetchEntries` run; single-entry edits bump only `galleryFetchToken`. */
let latestScanToken = 0;

const nonEmpty = <T,>(list: T[]) => (list.length > 0 ? list : null);

/** The latest run still owes the first full library. */
const scanStillOwed = (token: number, store: RuforgeStore) =>
  token === latestScanToken && !store.libraryScanned;

/** Last snapshot `fetchEntries` applied, and the `entries` array it produced. */
let lastAppliedGallerySnapshot: { json: string; entries: GalleryEntry[] } | null = null;

/** Serial for poster backfill so stale async work cannot chain a second scan after navigation. */
let galleryPosterEpoch = 0;
let galleryScrubEpoch = 0;

let deferredScrubBackfillQueue: MediaFile[] = [];

function playbackBlocksScrubBackfill(state: {
  playingFile: MediaFile | null;
  activeTab: ActiveTab;
}): boolean {
  return state.playingFile !== null || state.activeTab === "player";
}

function queueDeferredScrubBackfill(files: MediaFile[]) {
  const seen = new Set(deferredScrubBackfillQueue.map((f) => f.path));
  for (const f of files) {
    if (!seen.has(f.path)) {
      seen.add(f.path);
      deferredScrubBackfillQueue.push(f);
    }
  }
}

export function tryFlushDeferredScrubBackfill(get: () => RuforgeStore) {
  if (playbackBlocksScrubBackfill(get())) return;
  if (deferredScrubBackfillQueue.length === 0) return;
  const list = deferredScrubBackfillQueue;
  deferredScrubBackfillQueue = [];
  void (async () => {
    await ensureScrubSpritesForFiles(list, {
      onEnd: (path) => get().removeGalleryExtractingPath(path),
    });
    await get().fetchEntries({
      manageLoadingStart: false,
      skipPosterBackfill: true,
      skipScrubBackfill: true,
    });
  })();
}

export const createGallerySlice: StateCreator<
  RuforgeStore,
  [],
  [],
  GallerySlice
> = (set, get) => ({
  entries: mergeVirtualPlaylistsIntoEntries([]),
  libraryScanRevision: 0,
  galleryLoading: true,
  libraryScanned: false,
  galleryDesktopReady: false,
  extractingByPath: {},
  activeMenu: null,

  fetchEntries: async (opts) => {
    forgetMissingLocalImages();
    if (opts?.joinColdInFlight) {
      const joined = tryJoinColdGalleryFetch();
      if (joined) return joined;
    }
    noteGalleryFetchStart();
    const myToken = ++galleryFetchToken;
    latestScanToken = myToken;
    const manageLoadingStart = opts?.manageLoadingStart !== false;
    const skipPosterBackfill = opts?.skipPosterBackfill === true;
    const skipScrubBackfill = opts?.skipScrubBackfill === true;
    const posterEpoch =
      opts?.posterEpoch ??
      (skipPosterBackfill ? galleryPosterEpoch : (++galleryPosterEpoch, galleryPosterEpoch));
    const scrubEpoch =
      opts?.scrubEpoch ??
      (skipScrubBackfill ? galleryScrubEpoch : (++galleryScrubEpoch, galleryScrubEpoch));
    const { notify, settings } = get();
    if (manageLoadingStart) set({ galleryLoading: true });
    let posterBackfillList: MediaFile[] | null = null;
    let scrubBackfillList: MediaFile[] | null = null;
    try {
      const forceReindex =
        opts?.forceReindex === true || opts?.sweepDuplicates === true;
      const snapshot = await invoke<{
        version: string;
        ready: boolean;
        entries: GalleryEntry[];
      }>("get_library_snapshot", { force: forceReindex });
      const unique = snapshot.entries;
      // A single-entry edit discards the first scan: run it again or the library stays partial.
      if (myToken !== galleryFetchToken) return scanStillOwed(myToken, get()) ? get().fetchEntries(opts) : undefined;
      if (galleryPosterEpoch !== posterEpoch || galleryScrubEpoch !== scrubEpoch) return;
      const json = JSON.stringify(unique);
      const last = lastAppliedGallerySnapshot;
      if (
        opts?.skipIfUnchanged
        && last
        && last.json === json
        && last.entries === get().entries
      ) {
        if (get().galleryDesktopReady !== snapshot.ready) set({ galleryDesktopReady: snapshot.ready });
        return;
      }
      set((s) => {
        const synced = syncVirtualPlaylistsIntoState(unique, s.selectedPlaylist);
        lastAppliedGallerySnapshot = { json, entries: synced.entries };
        return {
          entries: synced.entries,
          selectedPlaylist: synced.selectedPlaylist,
          virtualPlaylistRecords: synced.virtualPlaylistRecords,
          galleryDesktopReady: snapshot.ready,
          libraryScanRevision: s.libraryScanRevision + 1,
        };
      });
      maybeRecordDailyLibrarySnapshot(unique);
      const mediaFiles = unique.flatMap((e) =>
        e.kind === "media" ? [e as MediaFile] : (e as PlaylistCollection).items,
      );
      if (!skipPosterBackfill) posterBackfillList = nonEmpty(filesMissingPoster(mediaFiles));
      if (!skipScrubBackfill && settings.autoDownloadScrubberPreviews !== false) {
        scrubBackfillList = nonEmpty(topNScrubBackfillCandidates(mediaFiles));
      }
    } catch (e) {
      console.error(e);
      if (myToken === galleryFetchToken) notify("Failed to load video library.");
    } finally {
      if (myToken === galleryFetchToken) set({ galleryLoading: false });
      // A retry has already taken over `latestScanToken` by now.
      if (scanStillOwed(myToken, get())) set({ libraryScanned: true });
    }

    if (posterBackfillList || scrubBackfillList) {
      const state = get();
      if (scrubBackfillList && playbackBlocksScrubBackfill(state)) {
        queueDeferredScrubBackfill(scrubBackfillList);
        scrubBackfillList = null;
      }
      void (async () => {
        await Promise.all([
          posterBackfillList
            ? ensurePostersForFiles(posterBackfillList)
            : Promise.resolve(),
          scrubBackfillList
            ? ensureScrubSpritesForFiles(scrubBackfillList, {
                onEnd: (path) => get().removeGalleryExtractingPath(path),
              })
            : Promise.resolve(),
        ]);
        if (myToken !== galleryFetchToken) return;
        if (galleryPosterEpoch !== posterEpoch || galleryScrubEpoch !== scrubEpoch) return;
        await get().fetchEntries({
          manageLoadingStart: false,
          skipPosterBackfill: true,
          skipScrubBackfill: true,
          posterEpoch,
          scrubEpoch,
        });
      })();
    }
  },

  ensureGalleryOnViewMount: async (opts) => {
    await runEnsureGalleryOnViewMount({
      forceCold: opts?.forceCold,
      fetchEntries: (fetchOpts) => get().fetchEntries(fetchOpts),
    });
  },

  removeGalleryEntryByPath: (path) => {
    galleryFetchToken += 1;
    mutateVirtualRecords((recs) => removePathFromAllRecords(recs, path));
    set((s) => {
      const without = removePathFromGalleryEntries(s.entries, path);
      const synced = syncVirtualPlaylistsIntoState(without, s.selectedPlaylist);
      return {
        entries: synced.entries,
        selectedPlaylist: synced.selectedPlaylist,
        virtualPlaylistRecords: synced.virtualPlaylistRecords,
        libraryScanRevision: s.libraryScanRevision + 1,
        galleryLoading: false,
        galleryDesktopReady: true,
      };
    });
  },

  upsertGalleryMediaFile: (file) => {
    galleryFetchToken += 1;
    set((s) => {
      const upserted = upsertMediaIntoGalleryEntries(s.entries, file);
      const synced = syncVirtualPlaylistsIntoState(upserted, s.selectedPlaylist);
      return {
        entries: synced.entries,
        selectedPlaylist: synced.selectedPlaylist,
        virtualPlaylistRecords: synced.virtualPlaylistRecords,
        libraryScanRevision: s.libraryScanRevision + 1,
        galleryLoading: false,
        galleryDesktopReady: true,
      };
    });
  },

  invalidateEntries: async (opts) => {
    if (!opts?.silent) set({ galleryLoading: true });
    await get().fetchEntries({
      manageLoadingStart: false,
      skipPosterBackfill: false,
      sweepDuplicates: opts?.sweepDuplicates,
      forceReindex: true,
    });
  },

  setGalleryActiveMenu: (activeMenu) => set({ activeMenu }),
  addGalleryExtractingPath: (path) =>
    set((s) => {
      const mediaPaths = s.entries.flatMap((e) =>
        e.kind === "media" ? [e.path] : e.items.map((item) => item.path),
      );
      const canonical = mediaPaths.find((p) => mediaPathsMatch(p, path)) ?? path;
      if (s.extractingByPath[canonical]) return s;
      return { extractingByPath: { ...s.extractingByPath, [canonical]: true } };
    }),
  removeGalleryExtractingPath: (path) =>
    set((s) => {
      const key =
        Object.keys(s.extractingByPath).find((p) => mediaPathsMatch(p, path)) ?? path;
      if (!s.extractingByPath[key]) return s;
      const next = { ...s.extractingByPath };
      delete next[key];
      return { extractingByPath: next };
    }),
  setGalleryExtractingPath: (path) =>
    set((s) => {
      if (!path) return { extractingByPath: {} };
      return { extractingByPath: { ...s.extractingByPath, [path]: true } };
    }),
});
