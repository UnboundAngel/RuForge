import { AnimatePresence, motion } from "motion/react";

import { exitTransition, overlayFadeTransition } from "@/lib/overlayMotion";

/** The title and the way out up top, where it never sits in the pen's path; a Done stamp takes its place at the end. */
export function ChapterHeader({ finishing, reduce, onSkip }: { finishing: boolean; reduce: boolean; onSkip: () => void }) {
  return (
    <div className="flex items-center justify-between gap-4 px-6 py-5">
      <h2 className="min-w-0 text-xl font-bold tracking-tight" style={{ color: "var(--music-text-primary)" }}>
        Play your first song
      </h2>
      <AnimatePresence initial={false} mode="wait">
        {finishing ? (
          <motion.span
            key="badge"
            className="shrink-0 rounded-full px-3 py-1 text-xs font-bold tracking-widest"
            style={{ background: "var(--music-accent)", color: "#fff" }}
            initial={{ opacity: 0, scale: reduce ? 1 : 0.6, rotate: reduce ? 0 : -8 }}
            animate={{
              opacity: 1,
              scale: 1,
              rotate: reduce ? 0 : -4,
              transition: reduce ? { duration: 0.2 } : { type: "spring", stiffness: 420, damping: 22 },
            }}
          >
            DONE
          </motion.span>
        ) : (
          <motion.button
            key="skip"
            type="button"
            className="rf-music-chapter-skip shrink-0"
            onClick={onSkip}
            exit={{ opacity: 0, transition: exitTransition(reduce, overlayFadeTransition) }}
          >
            I'll figure it out
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
