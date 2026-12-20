import type { ReactNode } from "react";
import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";

export type Tip = {
  id: string;
  /** Written like a message from RuForge to the user, in Angel's voice. */
  message: string;
  /** Substring of `message` to bold, e.g. the count. */
  emphasis?: string;
  action: { label: string; run: () => void };
  dismissLabel?: string;
  /** Sits at the start of the reply row, where a flight into the corner card can land at a known spot. */
  icon?: ReactNode;
  /** `data-tip-anchor` value of the control the tip is about; it points there when that control is on screen. */
  anchor?: string;
  /** Runs for the action too, so "answered once" logic lives in one place. */
  onClose?: () => void;
};

/** One tip at a time; later ones wait their turn. */
export const useTips = keepAcrossHmr(import.meta.hot, () => create<{ queue: Tip[] }>(() => ({ queue: [] })));

export function showTip(tip: Tip) {
  useTips.setState((s) => (s.queue.some((t) => t.id === tip.id) ? s : { queue: [...s.queue, tip] }));
}

export function closeTip(id: string, acted: boolean) {
  const tip = useTips.getState().queue.find((t) => t.id === id);
  if (!tip) return;
  useTips.setState((s) => ({ queue: s.queue.filter((t) => t.id !== id) }));
  if (acted) tip.action.run();
  tip.onClose?.();
}
