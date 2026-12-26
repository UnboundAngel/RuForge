import { useCallback, useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check } from "@/components/icons/blade/icons";
import { useMusicMenuEscape, useMusicMenuOutsideDismiss } from "@/components/music/musicMenuUi";
import {
  exitTransition,
  pageFadeTransition,
  REDUCED_PANEL_MOTION,
  notifyPanelMotion,
} from "@/lib/overlayMotion";
import { STARTER_QUESTS, useStarterProgress } from "@/lib/starterProgress";
import { stopStepsPreview, useStepsPreview } from "../steps/stepsPreview";
import { QuestLog } from "./QuestLog";

/** How long the finished 4/4 check stays before the chip leaves. */
const CHECK_HOLD_MS = 1400;

function useCheckHold(on: boolean, set: (v: boolean) => void): void {
  useEffect(() => {
    if (!on) return;
    const t = window.setTimeout(() => set(true), CHECK_HOLD_MS);
    return () => window.clearTimeout(t);
  }, [on, set]);
}

/** The Debugging preview's progress while it is on, else the real one. */
function useChipProgress() {
  const realDone = useStarterProgress((s) => s.done);
  const preview = useStepsPreview((s) => s.on);
  const previewDone = useStepsPreview((s) => s.questDone);
  return {
    preview,
    done: preview ? previewDone : realDone,
    // Leaving after 4/4 follows the real progress only, so a finished preview never hides the real chip.
    realAllDone: STARTER_QUESTS.every((id) => realDone[id] !== undefined),
  };
}

/** The chip leaves once the 4/4 check has held, for the real progress and the preview alike, or when hidden. */
function useChipVisible(preview: boolean, allDone: boolean, realAllDone: boolean): boolean {
  const dismissed = useStarterProgress((s) => s.questLogDismissed);
  const [finished, setFinished] = useState(false);
  const [previewLeft, setPreviewLeft] = useState(false);
  const doneAtMount = useRef(realAllDone);

  useEffect(() => {
    if (preview) setPreviewLeft(false);
  }, [preview]);

  useCheckHold(realAllDone && !doneAtMount.current, setFinished);
  useCheckHold(preview && allDone, setPreviewLeft);

  if (preview) return !previewLeft;
  return !dismissed && !finished && !(realAllDone && doneAtMount.current);
}

/** Sidebar chip counting the starter quests; opens the list. Leaves once all four are done or it is hidden. */
export function QuestLogChip() {
  const reduce = useReducedMotion();
  const { preview, done, realAllDone } = useChipProgress();
  const count = STARTER_QUESTS.filter((id) => done[id] !== undefined).length;
  const allDone = count === STARTER_QUESTS.length;
  const visible = useChipVisible(preview, allDone, realAllDone);

  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const labelId = useId();
  const close = useCallback(() => setOpen(false), []);

  // The Debugging preview shows the menu where a user would meet it: open beside its chip.
  useEffect(() => {
    if (preview) setOpen(true);
  }, [preview]);

  useMusicMenuEscape(open, close);
  useMusicMenuOutsideDismiss(open, rootRef, close, { preventDefault: false });

  // A finished preview turns itself off once the chip is gone, so the switch can replay it.
  const endPreview = () => {
    setOpen(false);
    stopStepsPreview();
  };

  return (
    <AnimatePresence onExitComplete={preview ? endPreview : undefined}>
      {visible ? (
        <motion.div
          key="quest-log"
          ref={rootRef}
          className="relative mb-1 flex justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: reduce ? 0 : pageFadeTransition.duration } }}
          exit={{ opacity: 0, transition: exitTransition(reduce, pageFadeTransition) }}
        >
          <button
            type="button"
            id={labelId}
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={`Getting started, ${count} of ${STARTER_QUESTS.length} done`}
            className="flex h-7 min-w-10 items-center justify-center gap-1 rounded-full bg-[#262626] px-2 text-sm font-semibold tabular-nums text-stone-300 transition-colors duration-150 hover:bg-[#333333] hover:text-stone-100"
          >
            {allDone ? (
              <Check size={14} className="text-[color:var(--accent)]" aria-hidden />
            ) : (
              <>
                <span className="text-[color:var(--accent)]">{count}</span>
                <span>/{STARTER_QUESTS.length}</span>
              </>
            )}
          </button>
          <AnimatePresence>
            {open ? (
              <motion.div
                key="panel"
                role="dialog"
                aria-label="Getting started"
                className="absolute bottom-0 left-full z-[200] ml-2 w-72 origin-bottom-left rounded-[20px] bg-[color:var(--rf-popover-bg)] shadow-[0_8px_20px_rgba(0,0,0,0.6)] ring-1 ring-white/[0.08]"
                {...(reduce ? REDUCED_PANEL_MOTION : notifyPanelMotion)}
              >
                <QuestLog
                  key={preview ? "preview" : "real"}
                  done={done}
                  labelledBy={labelId}
                  onClose={close}
                  preview={preview}
                />
              </motion.div>
            ) : null}
          </AnimatePresence>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
