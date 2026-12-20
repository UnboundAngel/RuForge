import { useMemo } from "react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { MediaFile } from "@/types";

/** Every scanned file by path, so panel rows resolve their file without scanning the library per row. */
export function useEntryFileIndex(): Map<string, MediaFile> {
  const entries = useRuforgeStore((s) => s.entries);
  return useMemo(() => {
    const out = new Map<string, MediaFile>();
    for (const e of entries) {
      if (e.kind === "playlist") {
        for (const f of e.items) out.set(f.path, f);
      } else {
        out.set(e.path, e);
      }
    }
    return out;
  }, [entries]);
}
