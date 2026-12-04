import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import { motionDuration, overlayPanelTransition } from "@/lib/overlayMotion";
import { closeTip, useTips, type Tip } from "./tipStore";
import { useTipAnchor } from "./useTipAnchor";
import "./tipBox.css";

const WIDTH = 288;
const EDGE = 12;
const GAP = 12;

function Message({ tip }: { tip: Tip }) {
  const at = tip.emphasis ? tip.message.indexOf(tip.emphasis) : -1;
  if (!tip.emphasis || at < 0) return <>{tip.message}</>;
  return (
    <>
      {tip.message.slice(0, at)}
      <strong className="font-semibold text-white">{tip.emphasis}</strong>
      {tip.message.slice(at + tip.emphasis.length)}
    </>
  );
}

/**
 * The app's one tip box. It points at the control the tip is about, so the user sees what it
 * refers to without reading twice; with nothing to point at it waits in the bottom-right corner.
 */
export function TipBox({ clearPlayerDock }: { clearPlayerDock: boolean }) {
  const tip = useTips((s) => s.queue[0]);
  const point = useTipAnchor(tip?.anchor);
  const reduceMotion = useReducedMotion();

  const left = point ? Math.min(Math.max(point.x - WIDTH / 2, EDGE), window.innerWidth - WIDTH - EDGE) : 0;
  const arrowX = point ? Math.min(Math.max(point.x - left, 18), WIDTH - 18) : 0;

  return (
    <AnimatePresence>
      {tip ? (
        <motion.div
          key={tip.id}
          initial={{ opacity: 0, y: 8, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6, scale: 0.96 }}
          transition={motionDuration(reduceMotion, overlayPanelTransition)}
          role="status"
          style={
            point
              ? { left, bottom: window.innerHeight - point.top + GAP, width: WIDTH, transformOrigin: `${arrowX}px 100%` }
              : { width: WIDTH, transformOrigin: "100% 100%" }
          }
          className={`rf-tip-card fixed z-[350] rounded-xl border px-4 pb-3 pt-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.55)] ${
            point ? "" : `right-4 ${clearPlayerDock ? "bottom-28" : "bottom-12"}`
          }`}
        >
          {point ? (
            <span
              aria-hidden
              className="rf-tip-card absolute -bottom-[6px] h-3 w-3 rotate-45 border-b border-r"
              style={{ left: arrowX - 6 }}
            />
          ) : null}
          <p className="text-[13px] leading-relaxed text-stone-200">
            <Message tip={tip} />
          </p>
          <div className="mt-3 flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => closeTip(tip.id, false)}
              className="rounded-full px-3 py-1.5 text-[12.5px] font-semibold text-stone-400 transition-colors hover:text-white"
            >
              {tip.dismissLabel ?? "Not now"}
            </button>
            <button
              type="button"
              onClick={() => closeTip(tip.id, true)}
              className="rf-tip-reply-primary rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-[filter,transform] duration-150 hover:brightness-110 active:scale-[0.97]"
            >
              {tip.action.label}
            </button>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
