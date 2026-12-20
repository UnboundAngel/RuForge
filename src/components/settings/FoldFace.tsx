import type { ReactNode } from "react";
import { motion } from "motion/react";
import type { useModalFold } from "./modalFold";

type Fold = ReturnType<typeof useModalFold>;

/** The pill's face, kept in the panel under the content at the fold target so the shrinking body is never empty. */
export function FoldFace({ fold, children }: { fold: Fold; children?: ReactNode }) {
  const r = fold.faceRect;
  if (!r || children == null) return null;
  return (
    <motion.div
      aria-hidden
      inert
      className="pointer-events-none absolute"
      style={{ left: r.left, top: r.top, width: r.w, height: r.h }}
      initial={{ opacity: 0, ...r.from }}
      animate={fold.faceAnimate}
      transition={fold.faceTransition}
    >
      {children}
    </motion.div>
  );
}
