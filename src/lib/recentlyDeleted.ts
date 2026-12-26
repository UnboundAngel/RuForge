import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";

/** Null until the first load. Deletes and restores adjust it, so nothing has to list the trash again. */
export const useRecentlyDeletedCount = keepAcrossHmr(import.meta.hot, () => create<{ count: number | null }>(() => ({ count: null })));

export const setRecentlyDeletedCount = (count: number) => useRecentlyDeletedCount.setState({ count });

export const bumpRecentlyDeletedCount = (by: number) =>
  useRecentlyDeletedCount.setState((s) => ({ count: s.count === null ? null : Math.max(0, s.count + by) }));

export type RecentlyDeletedEntry = {
  id: string;
  title: string;
  mediaPath: string;
  deletedAt: string;
  files: string[];
  recoverable: boolean;
  previewPath: string | null;
  sizeBytes: number | null;
};

export type RestoreRecentlyDeletedResult = {
  restored: boolean;
  recoverable: boolean;
  warnings: string[];
};

export function listRecentlyDeleted(): Promise<RecentlyDeletedEntry[]> {
  return invoke<RecentlyDeletedEntry[]>("list_recently_deleted");
}

export function restoreRecentlyDeleted(entryId: string): Promise<RestoreRecentlyDeletedResult> {
  return invoke<RestoreRecentlyDeletedResult>("restore_recently_deleted", { entryId });
}

export function removeRecentlyDeletedEntry(entryId: string): Promise<void> {
  return invoke("remove_recently_deleted_entry", { entryId });
}
