import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";
import { setHotkeyRecording } from "@/hooks/useHotkeys";
import type { HotkeyActionId } from "@/lib/hotkeys";

export type RecordTarget = { id: HotkeyActionId; slot: number };

/** One row records at a time; starting another cancels the first. */
export const useHotkeyRecorder = keepAcrossHmr(import.meta.hot, () => create<{
  target: RecordTarget | null;
  start: (t: RecordTarget) => void;
  stop: () => void;
}>((set) => ({
  target: null,
  start: (target) => {
    setHotkeyRecording(true);
    set({ target });
  },
  stop: () => {
    setHotkeyRecording(false);
    set({ target: null });
  },
})));

/** Settings calls this on close and tab change so a half-finished record never leaves hotkeys muted. */
export function stopHotkeyRecording(): void {
  if (useHotkeyRecorder.getState().target) useHotkeyRecorder.getState().stop();
}
