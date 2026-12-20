import type { Ref } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { exitTransition, overlayFadeTransition, overlaySettleTransition } from "@/lib/overlayMotion";
import { WhatsNewPillRow } from "./WhatsNewPillRow";

type Props = {
  /** Mounted whenever the notes are pending; only visible (and clickable) while the dialog is folded into it. */
  open: boolean;
  shown: boolean;
  version: string;
  /** Music mode and the video player keep a bar along the bottom edge. */
  raised: boolean;
  pillRef: Ref<HTMLDivElement>;
  onRestore: () => void;
  onDismiss: () => void;
};

// The shell travels onto this pill's rect, carrying a copy of its face, and trades places with it on one frame:
// folding at landing, expanding on click. Only the shadow (the shell's clip has none) fades in after the swap.
function pillMotion(reduced: boolean | null, shown: boolean) {
  const land = reduced ? 0 : overlaySettleTransition.duration;
  const fade = exitTransition(reduced, overlayFadeTransition);
  return {
    fade,
    swap: { duration: 0, delay: shown ? land : 0 },
    shadow: shown ? { ...fade, delay: land } : { duration: 0 },
  };
}

/** The dialog's folded form: a small pill above the bottom edge, under every dialog and toast. */
export function WhatsNewPill({ open, shown, version, raised, pillRef, onRestore, onDismiss }: Props) {
  const { fade, swap, shadow } = pillMotion(useReducedMotion(), shown);
  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="whats-new-pill"
          className={`pointer-events-none fixed inset-x-0 z-[260] flex justify-center ${raised ? "bottom-[104px]" : "bottom-3"}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: shown ? 1 : 0 }}
          exit={{ opacity: 0, transition: fade }}
          transition={swap}
          inert={shown ? undefined : true}
        >
          <div
            ref={pillRef}
            className="pointer-events-auto relative flex items-center rounded-full bg-[color:var(--rf-surface)] p-1"
          >
            <motion.div
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-full shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
              initial={false}
              animate={{ opacity: shown ? 1 : 0 }}
              transition={shadow}
            />
            <WhatsNewPillRow version={version} onRestore={onRestore} onDismiss={onDismiss} />
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
