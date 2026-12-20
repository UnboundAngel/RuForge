import { useEffect, useState } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { OVERLAY_EASE } from "@/lib/overlayMotion";
import { BOW_HOVER } from "./bowRibbon";
import { PresentBow } from "./PresentBow";
import "./presentWrap.css";

type Props = { onOpened: () => void };

const TUG = { type: "spring", stiffness: 210, damping: 24, mass: 0.9 } as const;
const UNTIE = { duration: 1.05, ease: [0.45, 0, 0.2, 1] } as const;

/** The Christmas release hands Achievements over wrapped: hover tugs the bow loose, a click unties it and the paper fades away. */
export function PresentWrap({ onOpened }: Props) {
  const reduced = useReducedMotion();
  const [held, setHeld] = useState(false);
  const [opening, setOpening] = useState(false);
  const progress = useMotionValue(0);
  const wrapOpacity = useMotionValue(1);
  const wrapScale = useMotionValue(1);
  const tagTurn = useTransform(progress, (v) => `rotate(${-9 - 10 * Math.min(1, v / BOW_HOVER)}deg)`);
  const tagOpacity = useTransform(progress, [BOW_HOVER, BOW_HOVER + 0.25], [1, 0]);

  useEffect(() => {
    if (opening || reduced) return;
    const c = animate(progress, held ? BOW_HOVER : 0, TUG);
    return () => c.stop();
  }, [held, opening, reduced, progress]);

  const open = () => {
    if (opening) return;
    setOpening(true);
    if (reduced) {
      void animate(wrapOpacity, 0, { duration: 0.2 }).then(onOpened);
      return;
    }
    animate(progress, 1, UNTIE);
    animate(wrapScale, 1.035, { duration: 0.6, ease: OVERLAY_EASE, delay: 0.75 });
    void animate(wrapOpacity, 0, { duration: 0.5, ease: "easeOut", delay: 0.75 }).then(onOpened);
  };

  return (
    <motion.button
      type="button"
      className="rf-wn-present absolute inset-0 z-20 cursor-pointer overflow-hidden focus-visible:outline-none"
      style={{ opacity: wrapOpacity, scale: wrapScale }}
      aria-label="Open the present"
      data-tooltip={opening ? undefined : "Open it"}
      disabled={opening}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      onClick={open}
    >
      <span className="rf-wn-present-paper absolute inset-0" aria-hidden />
      <span className="rf-wn-present-ribbon-v absolute inset-y-0 left-1/2" aria-hidden />
      <span className="rf-wn-present-ribbon-h absolute inset-x-0 top-[46%]" aria-hidden />
      <span className="rf-wn-present-bow absolute left-1/2 top-[46%]">
        <PresentBow progress={progress} idle={!held && !opening && !reduced} />
        <motion.span
          className="rf-wn-present-tag absolute font-[family-name:var(--font-hand)]"
          style={{ transform: tagTurn, opacity: tagOpacity }}
        >
          From Angel
        </motion.span>
      </span>
    </motion.button>
  );
}
