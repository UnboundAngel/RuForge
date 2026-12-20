import { motion, useReducedMotion } from "motion/react";
import { useLayoutEffect, useRef, type Dispatch, type SetStateAction } from "react";

import {
  NotificationCenterPanel,
  type NotificationCenterPanelProps,
} from "@/components/notifications/NotificationCenterPanel";
import { maxHeight } from "./islandNotificationsLayout";

/** A part of the panel that animates its own height reports every frame; a gap this long means it stopped. */
const RESIZE_BURST_GAP_MS = 80;

/** `tracking` is true while the panel is mid-way through its own height animation. */
export type IslandNotificationsSize = { height: number; tracking: boolean };

export function IslandNotificationsContent({
  panel,
  onSize,
}: {
  panel: NotificationCenterPanelProps;
  onSize: Dispatch<SetStateAction<IslandNotificationsSize | null>>;
}) {
  const reduceMotion = useReducedMotion();
  const bodyRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    let lastHeight = -1;
    let lastChangeAt = Number.NEGATIVE_INFINITY;
    let burstTimer = 0;
    const settle = () => onSize((s) => (s?.tracking ? { ...s, tracking: false } : s));
    const report = () => {
      const height = el.offsetHeight;
      if (height === lastHeight) return;
      const now = performance.now();
      onSize({ height, tracking: now - lastChangeAt < RESIZE_BURST_GAP_MS });
      lastHeight = height;
      lastChangeAt = now;
      window.clearTimeout(burstTimer);
      burstTimer = window.setTimeout(settle, RESIZE_BURST_GAP_MS);
    };
    report();
    const observer = new ResizeObserver(report);
    observer.observe(el);
    return () => {
      observer.disconnect();
      window.clearTimeout(burstTimer);
      settle();
    };
  }, [onSize]);

  return (
    <motion.div
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1, transition: reduceMotion ? { duration: 0 } : { duration: 0.2, delay: 0.1 } }}
      exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.95, transition: { duration: reduceMotion ? 0 : 0.15 } }}
      role="dialog"
      aria-label="Notifications"
      className="pointer-events-auto absolute inset-0 cursor-default"
      style={{ originY: 0 }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Sized by content, not by the shell, so the shell can spring to the reported height. */}
      <div ref={bodyRef} className="absolute inset-x-0 top-0 flex flex-col" style={{ maxHeight: maxHeight() }}>
        <NotificationCenterPanel {...panel} compact />
      </div>
    </motion.div>
  );
}
