import type { StateCreator } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import type { GalleryEntry, MediaFile, PlaylistCollection } from "../types";
import { mediaPathsMatch } from "../lib/mediaPathMatch";
import { recordActivity } from "../lib/activityLog";
import {
  reconcilePlaylistIdentities,
  relocationCandidates,
} from "../components/music/musicPlaylistIdentity";
import { musicTrackIdentityKey } from "../components/music/musicShelfDedup";
import { primaryArtist } from "../components/music/musicArtist";
import { isAudioOnlyPath } from "../mediaKind";
import { isDemoPlaylistPath } from "../lib/demoPlaylistPath";
import { removeRecordForDelete, stampAndSyncSavedPlaylists } from "../lib/downloadedMusicPlaylists";
import {
  WATCH_LATER_ID,
  addPathsToRecord,
  createVirtualPlaylistRecord,
  loadVirtualPlaylistRecords,
  moveRecordItem,
  mutateVirtualRecords,
  nextDefaultPlaylistTitle,
  pathInWatchLater,
  removePathFromRecord,
  reorderRecordByPath,
  saveVirtualPlaylistRecords,
  setRecordDetails,
  setRecordThumbnail,
  virtualPlaylistPath,
  type VirtualPlaylistRecord,
} from "../virtualPlaylists";
import { collectMediaIndex, mergeVirtualPlaylistsIntoEntries, stripVirtualPlaylists } from "../virtualPlaylistsMerge";
import { useRuforgeStore } from "./ruforgeStore";
import type { RuforgeStore, VirtualPlaylistSlice } from "./ruforgeStoreTypes";
import { pathKey as filePathKey } from "@/lib/pathKey";

const playlistIdentityKey = (file: MediaFile) => musicTrackIdentityKey(file, primaryArtist);

let relocationCheckGeneration = 0;

/** Follows moved files only after the disk confirms each original drive is mounted. */
function scheduleMovedFileFollow(library: MediaFile[], records: VirtualPlaylistRecord[]): void {
  const candidates = relocationCandidates(records, library, playlistIdentityKey);
  if (candidates.length === 0) return;
  const generation = ++relocationCheckGeneration;
  void invoke<boolean[]>("playlist_paths_relocatable", { paths: candidates })
    .then((answers) => {
      if (generation !== relocationCheckGeneration) return;
      const confirmed = new Set(
        candidates.filter((_, i) => answers[i] === true).map((p) => filePathKey(p)),
      );
      if (confirmed.size === 0) return;
      const disk = stripVirtualPlaylists(useRuforgeStore.getState().entries);
      const current = [...collectMediaIndex(disk).values()].filter((f) => isAudioOnlyPath(f.path));
      const result = reconcilePlaylistIdentities(
        loadVirtualPlaylistRecords(),
        current,
        playlistIdentityKey,
        (path) => confirmed.has(filePathKey(path)),
      );
      if (!result.changed) return;
      saveVirtualPlaylistRecords(result.records);
      useRuforgeStore.getState().refreshVirtualPlaylists();
    })
    .catch((e) => console.warn("playlist relocation check failed", e));
}

/** Stamps identity keys, saving only when something changed; moved files follow asynchronously. */
function reconcileMusicItemIdentities(
  disk: GalleryEntry[],
  records: VirtualPlaylistRecord[],
): VirtualPlaylistRecord[] {
  records = stampAndSyncSavedPlaylists(disk, records);
  if (!records.some((r) => r.kind === "music" && r.items.length > 0)) return records;
  const library = [...collectMediaIndex(disk).values()].filter((f) => isAudioOnlyPath(f.path));
  const result = reconcilePlaylistIdentities(records, library, playlistIdentityKey);
  let next = records;
  if (result.changed) {
    saveVirtualPlaylistRecords(result.records);
    next = loadVirtualPlaylistRecords();
  }
  scheduleMovedFileFollow(library, next);
  return next;
}

export function syncVirtualPlaylistsIntoState(
  entries: GalleryEntry[],
  selectedPlaylist: PlaylistCollection | null,
  records?: VirtualPlaylistRecord[],
): {
  entries: GalleryEntry[];
  selectedPlaylist: PlaylistCollection | null;
  virtualPlaylistRecords: VirtualPlaylistRecord[];
} {
  const disk = stripVirtualPlaylists(entries);
  // No stale-path pruning (offline drive or partial scan must not empty playlists); deletes go through the app.
  const nextRecords = reconcileMusicItemIdentities(disk, records ?? loadVirtualPlaylistRecords());
  const merged = mergeVirtualPlaylistsIntoEntries(disk, nextRecords);
  let nextSelected = selectedPlaylist;
  if (selectedPlaylist && !isDemoPlaylistPath(selectedPlaylist.path)) {
    // Folder playlists refresh too, so a video deleted from the open playlist leaves its list.
    const hit = merged.find(
      (e) => e.kind === "playlist" && e.path === selectedPlaylist.path,
    );
    nextSelected = hit && hit.kind === "playlist" ? hit : null;
  }
  return { entries: merged, selectedPlaylist: nextSelected, virtualPlaylistRecords: nextRecords };
}

export const createVirtualPlaylistSlice: StateCreator<
  RuforgeStore,
  [],
  [],
  VirtualPlaylistSlice
> = (set, get) => ({
  virtualPlaylistRecords: loadVirtualPlaylistRecords(),

  refreshVirtualPlaylists: () => {
    set((s) => {
      const synced = syncVirtualPlaylistsIntoState(s.entries, s.selectedPlaylist);
      return {
        entries: synced.entries,
        selectedPlaylist: synced.selectedPlaylist,
        virtualPlaylistRecords: synced.virtualPlaylistRecords,
        libraryScanRevision: s.libraryScanRevision + 1,
      };
    });
  },

  createVirtualPlaylist: (title, seedPaths = [], opts) => {
    const record = createVirtualPlaylistRecord(title, seedPaths, Date.now(), "video", opts?.gameId);
    mutateVirtualRecords((recs) => [...recs, record]);
    get().refreshVirtualPlaylists();
    return record.id;
  },

  createMusicPlaylist: (seedPaths = [], explicitTitle) => {
    const title =
      explicitTitle?.trim() || nextDefaultPlaylistTitle(loadVirtualPlaylistRecords());
    const record = createVirtualPlaylistRecord(title, seedPaths, Date.now(), "music");
    mutateVirtualRecords((recs) => [...recs, record]);
    get().refreshVirtualPlaylists();
    recordActivity({ kind: "music_playlist_created", playlistId: record.id });
    return record.id;
  },

  deleteVirtualPlaylist: (id) => {
    if (id === WATCH_LATER_ID) return false;
    const before = loadVirtualPlaylistRecords().find((r) => r.id === id);
    let removed = false;
    mutateVirtualRecords((recs) => {
      const next = removeRecordForDelete(recs, id);
      removed = next.length !== recs.length || next.some((r, i) => r !== recs[i]);
      return next;
    });
    if (!removed) return false;
    if (before?.kind === "music") {
      recordActivity({ kind: "music_playlist_deleted", playlistId: id });
    }
    const path = virtualPlaylistPath(id);
    set((s) => ({
      selectedPlaylist:
        s.selectedPlaylist?.path === path ? null : s.selectedPlaylist,
      musicDetail:
        s.musicDetail?.kind === "playlist" && s.musicDetail.id === id ? null : s.musicDetail,
    }));
    get().refreshVirtualPlaylists();
    return true;
  },

  renameVirtualPlaylist: (id, title) => {
    const trimmed = title.trim();
    if (!trimmed || id === WATCH_LATER_ID) return;
    mutateVirtualRecords((recs) =>
      recs.map((r) =>
        r.id === id ? { ...r, title: trimmed, updatedAt: Date.now() } : r,
      ),
    );
    get().refreshVirtualPlaylists();
  },

  updateVirtualPlaylistDetails: (id, details) => {
    if (id === WATCH_LATER_ID) return;
    mutateVirtualRecords((recs) =>
      recs.map((r) => (r.id === id ? setRecordDetails(r, details) : r)),
    );
    get().refreshVirtualPlaylists();
  },

  addToVirtualPlaylist: (id, paths) => {
    if (paths.length === 0) return;
    const before = loadVirtualPlaylistRecords().find((r) => r.id === id);
    const beforeCount = before?.items.length ?? 0;
    mutateVirtualRecords((recs) =>
      recs.map((r) => (r.id === id ? addPathsToRecord(r, paths) : r)),
    );
    get().refreshVirtualPlaylists();
    const after = loadVirtualPlaylistRecords().find((r) => r.id === id);
    const added = Math.max(0, (after?.items.length ?? beforeCount) - beforeCount);
    if (added > 0 && after?.kind === "music") {
      recordActivity({ kind: "music_tracks_added", count: added, playlistId: id });
    }
  },

  removeFromVirtualPlaylist: (id, path) => {
    mutateVirtualRecords((recs) =>
      recs.map((r) => (r.id === id ? removePathFromRecord(r, path) : r)),
    );
    get().refreshVirtualPlaylists();
  },

  removePathsFromVirtualPlaylist: (id, paths) => {
    if (paths.length === 0) return;
    mutateVirtualRecords((recs) =>
      recs.map((r) =>
        r.id === id ? paths.reduce((acc, p) => removePathFromRecord(acc, p), r) : r,
      ),
    );
    get().refreshVirtualPlaylists();
  },

  reorderVirtualPlaylist: (id, fromIndex, toIndex) => {
    // Indexes come from the hydrated list, which hides missing files the record still holds.
    const path = virtualPlaylistPath(id);
    const hydrated = get().entries.find(
      (e): e is PlaylistCollection => e.kind === "playlist" && e.path === path,
    );
    const fromPath = hydrated?.items[fromIndex]?.path;
    const toPath = hydrated?.items[toIndex]?.path;
    if (!fromPath || !toPath) return;
    get().reorderVirtualPlaylistByPath(id, fromPath, toPath);
  },

  reorderVirtualPlaylistByPath: (id, fromPath, toPath) => {
    mutateVirtualRecords((recs) =>
      recs.map((r) => (r.id === id ? reorderRecordByPath(r, fromPath, toPath) : r)),
    );
    get().refreshVirtualPlaylists();
  },

  moveVirtualPlaylistItem: (id, path, where) => {
    mutateVirtualRecords((recs) =>
      recs.map((r) => (r.id === id ? moveRecordItem(r, path, where) : r)),
    );
    get().refreshVirtualPlaylists();
  },

  setVirtualPlaylistThumbnail: (id, path) => {
    mutateVirtualRecords((recs) =>
      recs.map((r) => (r.id === id ? setRecordThumbnail(r, path) : r)),
    );
    get().refreshVirtualPlaylists();
  },

  toggleWatchLater: (path) => {
    let liked = false;
    mutateVirtualRecords((recs) =>
      recs.map((r) => {
        if (r.id !== WATCH_LATER_ID) return r;
        const has = r.items.some((i) => mediaPathsMatch(i.path, path));
        if (has) {
          liked = false;
          return removePathFromRecord(r, path);
        }
        liked = true;
        return addPathsToRecord(r, [path]);
      }),
    );
    get().refreshVirtualPlaylists();
    return liked;
  },

  isInWatchLater: (path) => pathInWatchLater(path),

  listVirtualPlaylistRecords: () => loadVirtualPlaylistRecords(),
});
