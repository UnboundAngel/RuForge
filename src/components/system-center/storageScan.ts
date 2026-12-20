import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { AppStorage } from "./systemCenterData";

/** Mirrors Rust `storage::StorageScan`. */
type StorageScan = { storage: AppStorage; scannedAt: number };

/** Survives tab switches, so coming back to Storage paints with no round trip at all. */
let lastScan: StorageScan | null = null;
let inFlight: Promise<StorageScan> | null = null;

function rescanOnce(): Promise<StorageScan> {
  inFlight ??= invoke<StorageScan>("system_center_storage")
    .then((scan) => {
      lastScan = scan;
      return scan;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

/**
 * Paints the saved scan first, then rescans in the background. The rescan only reads folders whose
 * contents changed, so it is usually quick, but the tab never waits on it.
 */
export function useStorageScan(): { scan: StorageScan | null; scanning: boolean; rescan: () => void } {
  const [scan, setScan] = useState<StorageScan | null>(lastScan);
  const [scanning, setScanning] = useState(true);

  const rescan = useCallback(() => {
    setScanning(true);
    rescanOnce()
      .then(setScan)
      .catch((e) => console.warn("[RuForge] system_center_storage failed", e))
      .finally(() => setScanning(false));
  }, []);

  useEffect(() => {
    let live = true;
    if (!lastScan) {
      invoke<StorageScan | null>("system_center_storage_cached")
        .then((saved) => {
          if (live && saved && !lastScan) setScan(saved);
        })
        .catch((e) => console.warn("[RuForge] system_center_storage_cached failed", e));
    }
    rescan();
    return () => {
      live = false;
    };
  }, [rescan]);

  return { scan, scanning, rescan };
}
