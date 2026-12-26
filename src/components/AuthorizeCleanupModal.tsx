import { useEffect, useMemo, useState, useRef, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Loader2 } from "@/components/icons/blade/icons";
import { releasePlaybackBeforeDelete } from "../releasePlaybackBeforeDelete";
import { bumpLocalImageGeneration } from "../lib/localImageSrc";
import { bumpRecentlyDeletedCount } from "../lib/recentlyDeleted";
import { deleteMediaErrorNotice } from "../lib/deleteMediaErrorNotice";
import { OVERLAY_Z_CLASS } from "../lib/overlayZIndex";
import { cn } from "../lib/utils";
import { recordActivity } from "../lib/activityLog";
import { isAudioOnlyPath } from "../mediaKind";
import { useRuforgeStore } from "../store/ruforgeStore";
import { youtubeUrlsMatch } from "../youtubeUrl";
import { askConfirm } from "./confirmApi";
import { CleanupListHeader } from "./CleanupListRow";
import { CLEANUP_HEADER_H } from "./cleanupLayout";
import { CleanupSection } from "./CleanupSection";
import { cleanupGroupMeta } from "./cleanupCategoryStyle";
import { CleanupUsageBar } from "./CleanupUsageBar";
import { SettingsModalBtnDanger, SettingsModalShell } from "./settings/SettingsModalShell";
import {
  buildCleanupCandidates,
  bytesToFreeForHeadroom,
  clearPlaybackStateForDeletedPaths,
  defaultSelectedPaths,
  formatBytes,
  formatCleanupBytes,
  groupCleanupCandidates,
  sortCleanupCandidates,
  type CleanupCategory,
  type CleanupFilterMode,
  type CleanupSort,
  type CleanupSortKey,
} from "../cleanupCandidates";

type DeleteBatchProgress = {
  done: number;
  total: number;
  path: string;
  deletedBytes: number;
};

/** Every internal video, least watched first (oldest breaks ties), so the default picks are the safest to lose. */
const LIST_MODE: CleanupFilterMode = "least_watched";

export function AuthorizeCleanupModal() {
  const open = useRuforgeStore((s) => s.cleanupModalOpen);
  const close = useRuforgeStore((s) => s.closeAuthorizeCleanupModal);
  const entries = useRuforgeStore((s) => s.entries);
  const internalVault = useRuforgeStore((s) => s.internalVault);
  const libraryLoading = useRuforgeStore((s) => s.galleryLoading);
  const limitGB = useRuforgeStore((s) => s.settings.storageLimitGB);
  const storageStats = useRuforgeStore((s) => s.storageStats);
  const notify = useRuforgeStore((s) => s.notify);
  const refreshStorageStats = useRuforgeStore((s) => s.refreshStorageStats);
  const removeGalleryEntryByPath = useRuforgeStore((s) => s.removeGalleryEntryByPath);

  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [deleteProgress, setDeleteProgress] = useState<{ done: number; total: number } | null>(null);
  const isMounted = useRef(true);
  const deleteProgressUnlistenRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      deleteProgressUnlistenRef.current?.();
      deleteProgressUnlistenRef.current = null;
    };
  }, []);

  const bytesNeeded = useMemo(
    () => (storageStats ? bytesToFreeForHeadroom(storageStats.total_bytes, limitGB) : null),
    [storageStats, limitGB],
  );

  // Always mounted, and entries change on every Library refresh, so a closed modal must not walk
  // the whole library each time. The last open list stays frozen so the closing fade does not flash empty.
  const listedEntriesRef = useRef<typeof entries | null>(null);
  if (open) listedEntriesRef.current = entries;
  const listedEntries = listedEntriesRef.current;
  const candidates = useMemo(
    () => (listedEntries ? buildCleanupCandidates(listedEntries, LIST_MODE, internalVault) : []),
    [listedEntries, internalVault],
  );
  const [sort, setSort] = useState<CleanupSort | null>(null);
  const groups = useMemo(
    () => groupCleanupCandidates(sortCleanupCandidates(candidates, sort)),
    [candidates, sort],
  );
  const [stuckCategories, setStuckCategories] = useState<ReadonlySet<CleanupCategory>>(() => new Set());
  const onSectionStuck = useCallback((category: CleanupCategory, stuck: boolean) => {
    setStuckCategories((prev) => {
      if (prev.has(category) === stuck) return prev;
      const next = new Set(prev);
      if (stuck) next.add(category);
      else next.delete(category);
      return next;
    });
  }, []);
  const currentGroup = useMemo(() => {
    for (let i = groups.length - 1; i >= 0; i--) {
      if (stuckCategories.has(groups[i].category)) return groups[i];
    }
    return null;
  }, [groups, stuckCategories]);
  // First click sorts, the second flips it, the third goes back to least watched first.
  const onSort = (key: CleanupSortKey) =>
    setSort((cur) => {
      if (cur?.key !== key) return { key, desc: key === "size" || key === "watched" };
      if (cur.desc === (key === "size" || key === "watched")) return { key, desc: !cur.desc };
      return null;
    });

  const selectedBytes = useMemo(() => {
    let n = 0;
    for (const c of candidates) {
      if (selected.has(c.file.path)) n += c.sizeBytes;
    }
    return n;
  }, [candidates, selected]);

  // Only reset when opening or when stats finally load.
  useEffect(() => {
    if (!open || bytesNeeded === null) return;
    setSelected(defaultSelectedPaths(candidates, bytesNeeded));
    setSort(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, bytesNeeded === null]);

  const togglePath = useCallback((path: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  const allSelected = candidates.length > 0 && candidates.every((c) => selected.has(c.file.path));
  const toggleSelectAll = () => {
    setSelected(allSelected ? new Set() : new Set(candidates.map((c) => c.file.path)));
  };
  const selectAllState = allSelected ? "all" : selected.size > 0 ? "some" : "none";

  // No Cancel button: Esc, the X and the scrim close it. Not while the delete confirm is up.
  const confirmingRef = useRef(false);
  useEffect(() => {
    if (!open || busy) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !confirmingRef.current) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, close]);

  const handleConfirm = async () => {
    const selectedCandidates = candidates.filter((c) => selected.has(c.file.path));
    const paths = selectedCandidates.map((c) => c.file.path);
    if (paths.length === 0) {
      notify("Select at least one video to remove.", "warning");
      return;
    }

    confirmingRef.current = true;
    const approved = await askConfirm({
      title: "Delete videos",
      message: `Remove ${paths.length} selected item${paths.length === 1 ? "" : "s"} from your library?`,
      confirmLabel: "Delete",
      cancelLabel: "Cancel",
      item: { title: `${paths.length} items`, detail: formatBytes(selectedBytes) },
    });
    // The confirm's own Esc keydown is still in flight; release on the next tick.
    setTimeout(() => {
      confirmingRef.current = false;
    }, 0);
    if (!approved) return;

    setBusy(true);
    setDeleteProgress({ done: 0, total: paths.length });
    const deletedPaths: string[] = [];
    try {
      deleteProgressUnlistenRef.current?.();
      const unlistenProgress = await listen<DeleteBatchProgress>("delete-media-batch-progress", (event) => {
        const { done, total, path } = event.payload;
        deletedPaths.push(path);
        removeGalleryEntryByPath(path);
        setSelected((prev) => {
          const next = new Set(prev);
          next.delete(path);
          return next;
        });
        if (isMounted.current) setDeleteProgress({ done, total });
      });
      deleteProgressUnlistenRef.current = unlistenProgress;

      await releasePlaybackBeforeDelete(paths);
      const deleted = await invoke<number>("delete_media_batch", { paths });
      const removed = deletedPaths.length > 0 ? deletedPaths : paths;
      recordActivity({ kind: "cleanup_run", items: removed.length, bytes: deleted });
      for (const path of removed) {
        const cand = selectedCandidates.find((c) => c.file.path === path);
        const bytes = cand?.file.size ?? 0;
        recordActivity({
          kind: "item_deleted",
          bytes,
          mediaKind: isAudioOnlyPath(path) ? "audio" : "video",
        });
      }
      bumpLocalImageGeneration();
      bumpRecentlyDeletedCount(removed.length);
      clearPlaybackStateForDeletedPaths(removed);

      const removedSet = new Set(deletedPaths);
      const jobIds = new Set<string>();
      for (const c of selectedCandidates) {
        if (!removedSet.has(c.file.path)) continue;
        const sourceUrl = c.file.sourceUrl?.trim();
        if (!sourceUrl) continue;
        for (const j of useRuforgeStore.getState().downloadJobs) {
          if (youtubeUrlsMatch(j.url, sourceUrl)) jobIds.add(j.id);
        }
      }
      const removeDownloadJob = useRuforgeStore.getState().removeDownloadJob;
      for (const id of jobIds) {
        await removeDownloadJob(id);
      }

      await refreshStorageStats();
      if (isMounted.current) {
        notify(`Freed ${formatBytes(deleted)} from your library.`);
        close();
      }
    } catch (e) {
      console.error(e);
      if (isMounted.current) {
        const notice = deleteMediaErrorNotice(e, "remaining videos");
        notify(notice.type === "warning" ? notice.message : "Cleanup failed.", notice.type);
      }
    } finally {
      deleteProgressUnlistenRef.current?.();
      deleteProgressUnlistenRef.current = null;
      if (isMounted.current) {
        setBusy(false);
        setDeleteProgress(null);
      }
    }
  };

  const hasByteGoal = bytesNeeded !== null && bytesNeeded > 0;
  const goalMet = hasByteGoal && selectedBytes >= bytesNeeded;
  const shortfall = hasByteGoal && !goalMet ? bytesNeeded - selectedBytes : 0;
  const description = hasByteGoal
    ? `Free about ${formatCleanupBytes(bytesNeeded)} to get back under your ${limitGB} GB limit.`
    : undefined;

  return (
    <SettingsModalShell
      open={open}
      onClose={close}
      titleId="rf-cleanup-title"
      eyebrow={null}
      title="Free internal space"
      description={description}
      zIndexClass={OVERLAY_Z_CLASS.fullscreen}
      maxWidthClass="max-w-[min(90vw,72rem)]"
      maxHeightClass="max-h-[min(88vh,52rem)]"
      bodyScrollInsetTop={candidates.length > 0 ? CLEANUP_HEADER_H : undefined}
      bodyClassName="pt-0 pb-1"
      footerClassName="pb-4 pt-3"
      disableDismiss={busy}
      footer={
        <>
          <p className="shrink-0 whitespace-nowrap text-[12px] tabular-nums text-stone-500">
            {shortfall > 0 && selected.size > 0 ? (
              <span className="text-amber-400/90">Need {formatBytes(shortfall)} more to reach the goal</span>
            ) : (
              <>
                <span className="font-semibold text-stone-200">{selected.size}</span> selected
                {selectedBytes > 0 && (
                  <>
                    {" · "}
                    <span className="font-semibold text-stone-200">{formatBytes(selectedBytes)}</span>
                  </>
                )}
              </>
            )}
          </p>
          <div className="mx-3 flex min-w-0 flex-1 items-center gap-3">
            <CleanupUsageBar groups={groups} selected={selected} />
            {hasByteGoal && (
              <span className="shrink-0 text-[11px] tabular-nums text-stone-500">
                <span className={cn(goalMet && "font-semibold text-[color:var(--accent)]")}>
                  {formatCleanupBytes(selectedBytes)}
                </span>{" "}
                of {formatCleanupBytes(bytesNeeded)}
              </span>
            )}
          </div>
          <SettingsModalBtnDanger
            onClick={() => void handleConfirm()}
            disabled={busy || selected.size === 0}
            className="gap-2"
          >
            {busy && <Loader2 size={13} className="animate-spin" />}
            {busy && deleteProgress
              ? `Deleting ${deleteProgress.done} of ${deleteProgress.total}`
              : busy
                ? "Deleting…"
                : "Delete selected"}
          </SettingsModalBtnDanger>
        </>
      }
    >
      {candidates.length > 0 && (
        <CleanupListHeader
          sort={sort}
          onSort={onSort}
          selectAll={selectAllState}
          busy={busy}
          onToggleAll={toggleSelectAll}
          current={
            currentGroup
              ? { category: currentGroup.category, meta: cleanupGroupMeta(currentGroup, selected) }
              : null
          }
        />
      )}

      {libraryLoading && candidates.length === 0 ? (
        <div className="flex min-h-[10rem] items-center justify-center gap-2 text-[12px] text-stone-500">
          <Loader2 size={16} className="animate-spin text-[color:var(--accent)]" />
          Loading library…
        </div>
      ) : candidates.length === 0 ? (
        <p className="py-10 text-center text-[13px] text-stone-500">
          nothing to clean up here, internal storage has no videos.
        </p>
      ) : (
        <div className="flex flex-col">
          {groups.map((group) => (
            <CleanupSection
              key={group.category}
              group={group}
              selected={selected}
              busy={busy}
              onToggle={togglePath}
              onStuckChange={onSectionStuck}
            />
          ))}
        </div>
      )}
    </SettingsModalShell>
  );
}
