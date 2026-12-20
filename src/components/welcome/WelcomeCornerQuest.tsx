import { useEffect } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { exitTransition, motionDuration, overlayPanelTransition } from "@/lib/overlayMotion";
import { setCornerQuest, useStarterProgress } from "@/lib/starterProgress";
import { useRuforgeStore } from "@/store/ruforgeStore";
import "./welcomeCornerQuest.css";

/** How long the finished check stays before the card leaves. */
const CHECK_HOLD_MS = 1400;

/**
 * What the welcome leaves behind when it collapses: a small card in the bottom-right corner, clear of the
 * download chip in the sidebar rail, the island at the top and the toasts at the bottom centre. The
 * starter watcher ticks first-download from real state; the card draws its check and leaves.
 */
export function WelcomeCornerQuest() {
  const reduce = useReducedMotion();
  const show = useStarterProgress((s) => s.cornerQuest);
  const done = useStarterProgress((s) => s.done["first-download"] !== undefined);
  const downloading = useRuforgeStore((s) => s.downloadJobs.some((j) => j.status === "downloading" || j.status === "queued"));

  useEffect(() => {
    if (!show || !done) return;
    const t = window.setTimeout(() => setCornerQuest(false), CHECK_HOLD_MS);
    return () => window.clearTimeout(t);
  }, [show, done]);

  return (
    <AnimatePresence>
      {show ? (
        <motion.aside
          key="corner-quest"
          className="rf-corner-quest"
          data-done={done ? "" : undefined}
          role="status"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: reduce ? 0 : 8, transition: exitTransition(reduce, overlayPanelTransition) }}
          transition={motionDuration(reduce, overlayPanelTransition)}
        >
          <span className="rf-corner-quest-mark" aria-hidden>
            <svg viewBox="0 0 20 20" className="rf-corner-quest-check">
              <path d="M5 10.5l3.4 3.4L15 6.8" />
            </svg>
          </span>
          <div>
            <small>Quest</small>
            <strong>{done ? "Download anything, done" : "Download anything"}</strong>
            {done ? null : (
              <span>
                {downloading ? "Keep exploring, I'll show you when it's in" : "Paste a link in Download, or add from the browser"}
              </span>
            )}
          </div>
        </motion.aside>
      ) : null}
    </AnimatePresence>
  );
}
