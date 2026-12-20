import { useLayoutEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";

import { OVERLAY_EASE, overlaySettleTransition } from "@/lib/overlayMotion";
import { inkUnder } from "@/components/tips/inkPaths";
import "./questLog.css";

/** The panel's content width (w-72 less p-3 and the rows' px-2), so the line is drawn in real pixels, not stretched. */
const LINE_W = 248;
const LINE_H = 14;
const LINE = inkUnder(2, LINE_H / 2, LINE_W - 4, 23, 12);
const WRITE_MS = overlaySettleTransition.duration * 1000 * 2;
const EASE = `cubic-bezier(${OVERLAY_EASE.join(", ")})`;

/**
 * Progress as a pen line over a dotted track. Opening the panel writes it from nothing to where you are; finishing a
 * step while it is open writes on from the old end, so each step reads as more ink, never a bar jumping.
 */
export function QuestProgressLine({ done, total }: { done: number; total: number }) {
  const reduce = useReducedMotion() ?? false;
  const inked = useRef<SVGPathElement>(null);
  const shown = useRef(0);

  useLayoutEffect(() => {
    const path = inked.current;
    if (!path || typeof path.getTotalLength !== "function") return;
    const len = path.getTotalLength();
    const to = total > 0 ? done / total : 0;
    const from = shown.current;
    shown.current = to;
    path.style.strokeDasharray = `${len} ${len + 2}`;
    path.style.strokeDashoffset = String(len * (1 - to));
    if (reduce || to === from || typeof path.animate !== "function") return;
    const a = path.animate([{ strokeDashoffset: len * (1 - from) }, { strokeDashoffset: len * (1 - to) }], {
      duration: WRITE_MS * Math.abs(to - from) + 200,
      delay: 120,
      easing: EASE,
      fill: "backwards",
    });
    return () => a.cancel();
  }, [done, total, reduce]);

  return (
    <svg width={LINE_W} height={LINE_H} viewBox={`0 0 ${LINE_W} ${LINE_H}`} className="rf-quest-line" aria-hidden>
      <path className="rf-quest-track" d={LINE} />
      <path ref={inked} className="rf-quest-inked" d={LINE} />
    </svg>
  );
}