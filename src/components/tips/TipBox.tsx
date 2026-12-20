import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";

import { exitTransition, overlayFadeTransition, overlayPanelTransition } from "@/lib/overlayMotion";
import { inkTrail, inkUnder, type Box } from "./inkPaths";
import { TipTrail } from "./TipInk";
import { INK, INK_DONE_AT, inkIn } from "./inkWrite";
import { cornerSpot, placeNote, TIP_TITLE_BAR, type TipView } from "./tipPlacement";
import { closeTip, useTips, type Tip } from "./tipStore";
import { useTipAnchor, useViewportSize } from "./useTipAnchor";
import "./tipBox.css";

const WIDTH = 288;
/** Until the note is measured; corrected before the first paint. */
const EST_HEIGHT = 110;
const BOTTOM_TOASTS = 48;
const BOTTOM_PLAYER = 112;

const BUSY = "p,h1,h2,h3,h4,h5,h6,button,a,img,video,input,textarea,select,label,[role=button],[role=link],[data-squish-cover]";
const SAMPLES = [0.15, 0.5, 0.85];

function hasOwnText(el: Element): boolean {
  for (const n of el.childNodes) if (n.nodeType === Node.TEXT_NODE && n.textContent?.trim()) return true;
  return false;
}

/** Points of a 3 by 3 grid over the spot that land on text, a control or art; the note itself does not count. */
function pageBusyness(b: Box): number {
  if (typeof document.elementsFromPoint !== "function") return 0;
  let hits = 0;
  for (const fx of SAMPLES) {
    for (const fy of SAMPLES) {
      const el = document.elementsFromPoint(b.x + b.w * fx, b.y + b.h * fy).find((e) => !e.closest(".rf-tip-note"));
      if (el && (el.closest(BUSY) || hasOwnText(el))) hits++;
    }
  }
  return hits;
}

/** Where `el` sits inside the note, undoing the note's entrance scale so the ink lines up once it settles. */
function localBox(el: Element | null, note: HTMLElement): Box | null {
  const r = el?.getClientRects()[0];
  if (!r) return null;
  const n = note.getBoundingClientRect();
  const k = n.width / note.offsetWidth || 1;
  return { x: (r.left - n.left) / k, y: (r.top - n.top) / k, w: r.width / k, h: r.height / k };
}

function Message({ tip, emRef }: { tip: Tip; emRef: RefObject<HTMLElement | null> }) {
  const at = tip.emphasis ? tip.message.indexOf(tip.emphasis) : -1;
  if (!tip.emphasis || at < 0) return <>{tip.message}</>;
  return (
    <>
      {tip.message.slice(0, at)}
      <strong ref={emRef} className="font-semibold text-white">
        {tip.emphasis}
      </strong>
      {tip.message.slice(at + tip.emphasis.length)}
    </>
  );
}

/** Underlines written inside the note: the answer, and the emphasis when there is no trail to say what matters. */
function NoteInk({ go, em, goAt, runKey, reduce }: {
  go: Box | null;
  em: Box | null;
  goAt: number;
  runKey: string;
  reduce: boolean;
}) {
  const goPath = useRef<SVGPathElement>(null);
  const emPath = useRef<SVGPathElement>(null);
  const ready = go !== null;

  useEffect(() => {
    if (!ready) return;
    const runs = [inkIn(emPath.current, INK.trailAt, INK.underMs + 80, reduce), inkIn(goPath.current, goAt, INK.underMs, reduce)];
    return () => runs.forEach((a) => a?.cancel());
  }, [ready, goAt, runKey, reduce]);

  return (
    <svg className="rf-tip-under" aria-hidden>
      {em ? <path ref={emPath} className="rf-tip-pen" d={inkUnder(em.x, em.y + em.h + 1, em.w, 9)} /> : null}
      {go ? <path ref={goPath} className="rf-tip-pen" d={inkUnder(go.x, go.y + go.h + 1, go.w, 3)} /> : null}
    </svg>
  );
}

function TipNote({ tip, spot, trail, reduce, onHeight }: {
  tip: Tip;
  spot: { x: number; y: number };
  trail: boolean;
  reduce: boolean;
  onHeight: (h: number) => void;
}) {
  const note = useRef<HTMLDivElement>(null);
  const goLabel = useRef<HTMLSpanElement>(null);
  const em = useRef<HTMLElement>(null);
  const [lines, setLines] = useState<{ go: Box | null; em: Box | null }>({ go: null, em: null });

  useLayoutEffect(() => {
    const n = note.current;
    if (!n) return;
    onHeight(n.offsetHeight);
    setLines({ go: localBox(goLabel.current, n), em: localBox(em.current, n) });
  }, [onHeight]);

  return (
    <motion.div
      ref={note}
      initial={reduce ? { opacity: 0, x: spot.x, y: spot.y } : { opacity: 0, x: spot.x, y: spot.y + 8, scale: 0.96 }}
      animate={{ opacity: 1, x: spot.x, y: spot.y, scale: 1 }}
      exit={
        reduce
          ? { opacity: 0, transition: exitTransition(reduce, overlayFadeTransition) }
          : { opacity: 0, y: spot.y + 6, scale: 0.96, transition: exitTransition(reduce, overlayPanelTransition) }
      }
      transition={reduce ? overlayFadeTransition : overlayPanelTransition}
      role="status"
      style={{ width: WIDTH }}
      className="rf-tip-note fixed left-0 top-0 z-[350] px-4 pb-3 pt-3.5"
    >
      <NoteInk go={lines.go} em={trail ? null : lines.em} goAt={trail ? INK_DONE_AT : INK.trailAt + 120} runKey={tip.id} reduce={reduce} />
      <div className="flex items-start gap-3">
        {tip.icon ? <span className="flex shrink-0 pt-0.5">{tip.icon}</span> : null}
        <p className="text-[13px] leading-relaxed text-stone-300">
          <Message tip={tip} emRef={em} />
        </p>
      </div>
      <div className="mt-2.5 flex items-baseline gap-4">
        <button
          type="button"
          onClick={() => closeTip(tip.id, true)}
          className="rf-tip-go -mx-1.5 -my-1 rounded-full px-1.5 py-1 text-[13px] font-bold transition-[filter,transform] duration-150 hover:brightness-125 active:scale-[0.97]"
        >
          <span ref={goLabel}>{tip.action.label}</span>
        </button>
        <button
          type="button"
          onClick={() => closeTip(tip.id, false)}
          className="-my-1 rounded-full py-1 text-[12.5px] font-semibold text-stone-500 transition-colors hover:text-white"
        >
          {tip.dismissLabel ?? "Not now"}
        </button>
      </div>
    </motion.div>
  );
}

/**
 * The app's one tip box. A tip about a control sits in free space near it and draws a dotted trail over to it, with
 * a loop around it, so the user sees what it means without reading twice. With nothing on screen to point at it waits
 * in the bottom-right corner and only underlines the part that matters.
 */
export function TipBox({ clearPlayerDock }: { clearPlayerDock: boolean }) {
  const tip = useTips((s) => s.queue[0]);
  const target = useTipAnchor(tip?.anchor);
  const screen = useViewportSize();
  const reduce = useReducedMotion() ?? false;
  const [height, setHeight] = useState(EST_HEIGHT);

  // Reads the page to find free space, so only when the target, the note or the window changes, not every render.
  const { spot, ink } = useMemo(() => {
    const view: TipView = { ...screen, top: TIP_TITLE_BAR, bottom: clearPlayerDock ? BOTTOM_PLAYER : BOTTOM_TOASTS };
    const size = { w: WIDTH, h: height };
    const at = (target && placeNote(target, size, view, pageBusyness)) ?? cornerSpot(size, view);
    return { spot: at, ink: target ? inkTrail({ ...at, ...size }, target) : null };
  }, [target, height, screen, clearPlayerDock]);

  return (
    <AnimatePresence>
      {tip ? (
        <TipNote key={tip.id} tip={tip} spot={spot} trail={ink !== null} reduce={reduce} onHeight={setHeight} />
      ) : null}
      {tip && ink ? <TipTrail key={`trail-${tip.id}`} ink={ink} runKey={tip.id} reduce={reduce} /> : null}
    </AnimatePresence>
  );
}
