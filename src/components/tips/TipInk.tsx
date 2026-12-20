import { motion } from "motion/react";
import { useEffect, useId, useRef } from "react";

import { exitTransition, overlayPanelTransition } from "@/lib/overlayMotion";
import type { InkTrail } from "./inkPaths";
import { INK, inkIn } from "./inkWrite";

/** The dotted trail from the note to its target and the ring around the target, over the whole window. */
export function TipTrail({ ink, runKey, reduce, className }: {
  ink: InkTrail;
  runKey: string;
  reduce: boolean;
  /** Recolors the ink for a surface with its own palette. */
  className?: string;
}) {
  const maskId = `rf-tip-mask-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const maskPath = useRef<SVGPathElement>(null);
  const loopPath = useRef<SVGPathElement>(null);

  // Keyed on the tip, not the geometry: a target that slides keeps its ink, it is not written again.
  useEffect(() => {
    const runs = [
      inkIn(maskPath.current, INK.trailAt, INK.trailMs, reduce),
      inkIn(loopPath.current, INK.trailAt + INK.trailMs - 60, INK.loopMs, reduce),
    ];
    return () => runs.forEach((a) => a?.cancel());
  }, [runKey, reduce]);

  return (
    <motion.svg
      className={className ? `rf-tip-ink ${className}` : "rf-tip-ink"}
      aria-hidden
      exit={{ opacity: 0, transition: exitTransition(reduce, overlayPanelTransition) }}
    >
      <mask id={maskId} maskUnits="userSpaceOnUse">
        <path ref={maskPath} className="rf-tip-pen rf-tip-ink-mask" d={ink.trail} />
      </mask>
      <path className="rf-tip-trail" d={ink.trail} mask={`url(#${maskId})`} />
      <path ref={loopPath} className="rf-tip-pen rf-tip-loop" d={ink.loop} />
    </motion.svg>
  );
}
