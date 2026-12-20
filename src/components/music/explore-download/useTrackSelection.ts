import { useCallback, useRef, useState } from "react";
import { musicTrackKey, type MusicTrackInfo } from "@/lib/musicExploreTracks";

export function useTrackSelection() {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const lastClickIndexRef = useRef<number | null>(null);

  const clearSelection = useCallback(() => {
    setSelected(new Set());
    lastClickIndexRef.current = null;
  }, []);

  const handleRowClick = useCallback((
    items: MusicTrackInfo[],
    index: number,
    key: string,
    shiftKey: boolean,
  ) => {
    if (shiftKey && lastClickIndexRef.current !== null) {
      const anchor = lastClickIndexRef.current;
      const start = Math.min(anchor, index);
      const end = Math.max(anchor, index);
      const rangeKeys: string[] = [];
      for (let i = start; i <= end; i++) {
        rangeKeys.push(musicTrackKey(items[i], i));
      }
      setSelected((prev) => {
        const allInRangeSelected = rangeKeys.every((k) => prev.has(k));
        const next = new Set(prev);
        if (allInRangeSelected) {
          for (const k of rangeKeys) next.delete(k);
        } else {
          for (const k of rangeKeys) next.add(k);
        }
        return next;
      });
      lastClickIndexRef.current = index;
      return;
    }
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
    lastClickIndexRef.current = index;
  }, []);

  return { selected, setSelected, clearSelection, handleRowClick };
}
