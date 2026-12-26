import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { exitTransition, motionDuration, overlayFadeTransition } from "@/lib/overlayMotion";
import { OVERLAY_Z_CLASS } from "@/lib/overlayZIndex";
import { markLocalRead } from "@/notifications/notificationCenterStore";
import { NOTE_ID, RECAP_YEAR } from "./note";
import { NO_CAST } from "./prints/castCovers";
import type { Recap } from "./recapLoader";
import { Stage } from "./stage/Stage";
import type { RecapBundle, SlideId } from "./types";
import { useSoundtrack } from "./useSoundtrack";
import "./recap.css";

/** One painted frame of the full wall, for the covers to fly from. */
const WALL_MS = 60;
const TAP_MS = 280;

const NO_SLIDES: SlideId[] = [];
const LOADING_PLAN: SlideId[] = ["opener"];
/** All the opener reads while there is no cast. */
const LOADING_DATA = { year: RECAP_YEAR, downloads: 0, since: {} } as RecapBundle;

/** `recap` is null while it is still being printed. */
type Props = { recap: Recap | null; onClose: () => void };

/** Keeps Tab inside the dialog, wrapping at either end. */
function stepFocus(dialog: HTMLElement | null, back: boolean) {
  const stops = [...(dialog?.querySelectorAll("button") ?? [])].filter((b) => !b.closest("[inert]"));
  const at = stops.indexOf(document.activeElement as HTMLButtonElement);
  const next = at < 0 && back ? stops.length - 1 : at + (back ? -1 : 1);
  stops[(next + stops.length) % stops.length]?.focus();
}

export function RecapSlideshow({ recap, onClose }: Props) {
  const reduce = useReducedMotion();
  const plan = recap?.plan ?? NO_SLIDES;
  const [open, setOpen] = useState(true);
  const [printing, setPrinting] = useState(!recap);
  const [step, setStep] = useState(recap ? -1 : 0);
  const seen = useRef(new Set<number>());
  const [paused, setPaused] = useState(false);
  const [holding, setHolding] = useState(false);
  const pressed = useRef<{ x: number; at: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const sound = useSoundtrack(recap, open);

  useEffect(() => {
    const timer = setTimeout(() => setStep((s) => Math.max(s, 0)), WALL_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!recap || recap.sample || step < 0) return;
    seen.current.add(step);
    if (seen.current.size === plan.length) markLocalRead([NOTE_ID]);
  }, [recap, step, plan.length]);

  const go = useCallback(
    (next: number) => {
      if (next < 0 || next >= plan.length || next === step) return;
      if (reduce && document.startViewTransition) document.startViewTransition(() => flushSync(() => setStep(next)));
      else setStep(next);
    },
    [plan.length, step, reduce],
  );

  useEffect(() => {
    const before = document.activeElement;
    root.current?.focus();
    return () => (before as HTMLElement | null)?.focus?.();
  }, []);

  useEffect(() => {
    // The library and player behind listen on document, so this has to answer first.
    const onKey = (e: KeyboardEvent) => {
      const onButton = document.activeElement instanceof HTMLButtonElement && root.current?.contains(document.activeElement);
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") go(step + 1);
      else if (e.key === "ArrowLeft") go(step - 1);
      else if (e.key === " " && !onButton) setPaused((p) => !p);
      else if (e.key === "Tab") stepFocus(root.current, e.shiftKey);
      else {
        if (onButton) e.stopPropagation();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [close, go, step]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as Element).closest("button")) return;
    pressed.current = { x: e.clientX, at: performance.now() };
    setHolding(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const release = (tap: boolean) => {
    const start = pressed.current;
    pressed.current = null;
    setHolding(false);
    if (tap && start && performance.now() - start.at < TAP_MS) go(step + (start.x < window.innerWidth / 2 ? -1 : 1));
  };

  const bars = {
    count: plan.length,
    step,
    playing: open && !paused && !holding,
    onPick: go,
    onEnd: () => go(step + 1),
    onClose: close,
    sound,
  };

  // Drawn in place, not on the body: the toast host sits just above this tier inside the same shell.
  return (
    <AnimatePresence onExitComplete={onClose}>
      {open && (
        <motion.div
          ref={root}
          role="dialog"
          aria-modal="true"
          aria-label={`Your ${RECAP_YEAR} in RuForge`}
          aria-busy={!recap}
          tabIndex={-1}
          data-reduce={Boolean(reduce)}
          className={`rp-root fixed inset-0 ${OVERLAY_Z_CLASS.captureViewer} select-none outline-none`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: motionDuration(reduce, overlayFadeTransition) }}
          exit={{ opacity: 0, transition: exitTransition(reduce, overlayFadeTransition) }}
        >
          <div
            className="absolute inset-0"
            onPointerDown={onPointerDown}
            onPointerUp={() => release(true)}
            onPointerCancel={() => release(false)}
          >
            {printing && (
              <div className="rp-printing absolute inset-0">
                <Stage data={LOADING_DATA} plan={LOADING_PLAN} cast={NO_CAST} bars={{ ...bars, count: 0, step: 0 }} />
              </div>
            )}
            {recap && (
              <motion.div
                className="absolute inset-0"
                initial={printing ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                transition={motionDuration(reduce, overlayFadeTransition)}
                onAnimationComplete={() => setPrinting(false)}
              >
                <Stage data={recap.data} plan={plan} cast={recap.cast} bars={bars} />
              </motion.div>
            )}
          </div>
          <div className="absolute inset-x-0 top-0 h-[var(--rf-titlebar-h)]" data-tauri-drag-region />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
