import { useEffect, useState } from "react";
import { checkHealth } from "../../api";
import { readSettings } from "../../settings";
import { readUsage } from "../../storage";

const PING_EVERY_MS = 5000;

/** Round trip to the PC, measured only while the drawer is open so a closed menu costs no requests. */
export function usePing(open: boolean, connected: boolean): number | null {
  const [ms, setMs] = useState<number | null>(null);
  useEffect(() => {
    if (!open || !connected) {
      setMs(null);
      return;
    }
    let cancelled = false;
    const probe = async () => {
      if (document.hidden) return;
      const start = performance.now();
      const ok = await checkHealth();
      if (!cancelled) setMs(ok ? Math.round(performance.now() - start) : null);
    };
    void probe();
    const timer = window.setInterval(() => void probe(), PING_EVERY_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [open, connected]);
  return ms;
}

export type Storage = { usedBytes: number; capBytes: number };

/** Saved media against the cap from Downloads and storage, read again each time the drawer opens. */
export function useStorage(open: boolean): Storage | null {
  const [storage, setStorage] = useState<Storage | null>(null);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void readUsage().then((u) => {
      if (!cancelled) setStorage({ usedBytes: u.savedBytes, capBytes: readSettings().storageLimitMb * 1024 * 1024 });
    });
    return () => {
      cancelled = true;
    };
  }, [open]);
  return storage;
}
