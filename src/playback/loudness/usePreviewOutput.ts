import { useEffect, type RefObject } from "react";
import { mediaOutputGain } from "@/applyMediaOutputState";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { attachVolumeLeveler } from "./volumeLeveler";

/**
 * Inline previews (library hover, feed cards) at the app volume with leveling, like the players.
 * Left alone they play at element volume 1, louder than anything the user set. The leveler runs
 * only while `active`, so a grid of idle cards keeps no timers.
 */
export function usePreviewOutput(ref: RefObject<HTMLMediaElement | null>, active: boolean): void {
  const volume = useRuforgeStore((s) => s.volume);

  useEffect(() => {
    const el = ref.current;
    if (active && el) el.volume = mediaOutputGain(el, volume);
  }, [ref, active, volume]);

  useEffect(() => (active ? attachVolumeLeveler(() => ref.current) : undefined), [ref, active]);
}
