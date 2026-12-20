import { invoke } from "@tauri-apps/api/core";
import type { StoreApi } from "zustand";
import type { DownloadJob } from "../../downloadQueue";
import { deliverUserNotification } from "../../systemNotify";
import { recordDownloadNotification } from "../../notifications/sources/downloadItems";
import {
  applyStorageFit,
  NOT_ENOUGH_STORAGE_LABEL,
  type DiskSpaceProbe,
  type StorageFitContext,
} from "../../storageFit";
import { mediaPathsMatch } from "../../lib/mediaPathMatch";
import type { RuforgeStore } from "../ruforgeStoreTypes";

/**
 * Last `get_disk_space` answer. Promotion reads it synchronously so the hero still flips to
 * downloading on the same tick; a refresh runs alongside and re-pumps when the numbers move.
 */
let diskProbes: DiskSpaceProbe[] = [];
let diskProbesAt = 0;
let diskProbesInflight: Promise<void> | null = null;
/** Downloads write for minutes at a time, so a few seconds of staleness costs nothing. */
const DISK_PROBE_TTL_MS = 4000;

function storageGateDirs(jobs: DownloadJob[]): string[] {
  const dirs: string[] = [];
  for (const j of jobs) {
    if (j.status !== "queued" && j.status !== "downloading" && j.status !== "paused") continue;
    const dir = j.options.outputDir.trim();
    if (dir && !dirs.some((d) => mediaPathsMatch(d, dir))) dirs.push(dir);
  }
  return dirs;
}

export function storageFitContext(get: () => RuforgeStore): StorageFitContext {
  const { saveToInternal, internalVault, storageStats, settings } = get();
  const limitGb = Number(settings.storageLimitGB);
  const vaultCap =
    saveToInternal && storageStats && Number.isFinite(limitGb) && limitGb > 0
      ? { dir: internalVault, usedBytes: storageStats.total_bytes, limitBytes: limitGb * 1024 ** 3 }
      : null;
  return { disks: diskProbes, vaultCap };
}

/** Library size just moved (finish, cleanup, folder switch), so free space likely did too. */
export function expireDiskProbes(): void {
  diskProbesAt = 0;
}

/** Resolves true when the probe answer changed, so the caller knows to re-run promotion. */
export async function refreshDiskProbes(get: () => RuforgeStore): Promise<boolean> {
  const dirs = storageGateDirs(get().downloadJobs);
  const covered = dirs.every((d) => diskProbes.some((p) => mediaPathsMatch(p.dir, d)));
  if (dirs.length === 0 || (covered && Date.now() - diskProbesAt < DISK_PROBE_TTL_MS)) {
    return false;
  }
  if (diskProbesInflight) {
    await diskProbesInflight;
    return true;
  }
  const before = JSON.stringify(diskProbes);
  diskProbesInflight = (async () => {
    try {
      diskProbes = await invoke<DiskSpaceProbe[]>("get_disk_space", { dirs });
    } catch {
      // Without a reading the gate stays open; a failed probe must not strand the queue.
      diskProbes = [];
    }
    diskProbesAt = Date.now();
  })();
  try {
    await diskProbesInflight;
  } finally {
    diskProbesInflight = null;
  }
  return JSON.stringify(diskProbes) !== before;
}

export function announceStorageBlocks(get: () => RuforgeStore, newlyBlocked: DownloadJob[]): void {
  if (newlyBlocked.length === 0) return;
  const capOnly = newlyBlocked.every((j) => j.storageBlock === "cap");
  const count = newlyBlocked.length;
  const what = count === 1 ? "A download is" : `${count} downloads are`;
  const why = capOnly ? "no room left under your storage limit" : "not enough free disk space";
  void deliverUserNotification(
    {
      dedupeKey: `download-storage-block:${newlyBlocked.map((j) => j.id).join(",")}`,
      body: `${NOT_ENOUGH_STORAGE_LABEL}. ${what} on hold: ${why}.`,
      kind: "warning",
    },
    (message, type) => get().notify(message, type),
  );
  recordDownloadNotification("download-blocked", {
    jobIds: newlyBlocked.map((j) => j.id),
    title: NOT_ENOUGH_STORAGE_LABEL,
    error: `${what} on hold: ${why}.`,
  });
}

/** Marks rows without promoting, so held batches show storage blocks before Download is clicked. */
export function syncStorageFlags(
  get: () => RuforgeStore,
  set: StoreApi<RuforgeStore>["setState"],
): void {
  const before = get().downloadJobs;
  const { jobs, newlyBlocked } = applyStorageFit(before, storageFitContext(get));
  if (jobs === before) return;
  set({ downloadJobs: jobs });
  announceStorageBlocks(get, newlyBlocked);
  const lifted = before.some(
    (j) => j.storageBlock && j.approval === "auto" && !jobs.find((n) => n.id === j.id)?.storageBlock,
  );
  if (lifted) get().pumpDownloadQueue();
}

export function gateStorageAfterEnqueue(
  get: () => RuforgeStore,
  set: StoreApi<RuforgeStore>["setState"],
): void {
  syncStorageFlags(get, set);
  void refreshDiskProbes(get).then((changed) => {
    if (changed) syncStorageFlags(get, set);
  });
}
