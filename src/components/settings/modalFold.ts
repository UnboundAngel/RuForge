import { useRef } from "react";
import { useReducedMotion } from "motion/react";
import {
  exitTransition,
  motionDuration,
  overlayFadeTransition,
  overlayPanelTransition,
  overlaySettleTransition,
} from "../../lib/overlayMotion";

/** Where the dialog lands: the target's viewport rect. */
export type FoldTarget = { x: number; y: number; w: number; h: number };

/** Clip that cuts the panel down to `to`, no taller than a capsule; with no target, the full panel (room left for its shadow). */
function clipFor(panel: Pick<DOMRect, "top" | "left" | "right" | "bottom"> | null, to: FoldTarget | null, rest: number) {
  if (!panel || !to) return `inset(-80px -80px -80px -80px round ${rest}px)`;
  const top = to.y - to.h / 2 - panel.top;
  const left = to.x - to.w / 2 - panel.left;
  const right = panel.right - (to.x + to.w / 2);
  const bottom = panel.bottom - (to.y + to.h / 2);
  return `inset(${top}px ${right}px ${bottom}px ${left}px round ${to.h / 2}px)`;
}

/** How far the panel must move vertically for `to` to sit inside it. */
function shiftInto(panel: DOMRect, to: FoldTarget) {
  const below = to.y + to.h / 2 - panel.bottom;
  const above = to.y - to.h / 2 - panel.top;
  if (below > 0) return below;
  return above < 0 ? above : 0;
}

/**
 * A clip cannot paint outside its element, so a pill past the panel's edge would be cut off: the panel slides by
 * `shift` over the same clock instead, so the target lands inside its box. `face` is the pill's row in panel
 * coordinates, riding from the panel's centre; `squeeze` is the uniform scale that takes the body down to the pill.
 */
function foldGeometry(rest: DOMRect | null, to: FoldTarget | null) {
  if (!rest || !to) return { shift: 0, squeeze: 1, panel: null, face: null };
  const shift = shiftInto(rest, to);
  return {
    shift,
    squeeze: Math.max(to.w / rest.width, to.h / rest.height),
    panel: { left: rest.left, right: rest.right, top: rest.top + shift, bottom: rest.bottom + shift },
    face: {
      left: to.x - to.w / 2 - rest.left,
      top: to.y - to.h / 2 - rest.top - shift,
      w: to.w,
      h: to.h,
      from: { x: rest.left + rest.width / 2 - to.x, y: rest.top + rest.height / 2 - to.y + shift },
    },
  };
}

type Clock = { duration: number } & Record<string, unknown>;

/**
 * Folding starts from the panel's own box and expanding ends on it (then opens out to the shadow room), so the clip's
 * edge is the visible edge for the whole travel: outside the box nothing paints, a clip edge out there would not show.
 */
function clipMotion(c: { folded: boolean; once: boolean; foldClip: string; lastFold: string; radius: number }, travel: Clock, fade: Clock) {
  const { folded, once, foldClip, lastFold, radius } = c;
  const box = `inset(0px 0px 0px 0px round ${radius}px)`;
  const full = clipFor(null, null, radius);
  if (folded) return { to: [box, foldClip], transition: travel };
  if (!once) return { to: full, transition: travel };
  const total = travel.duration + fade.duration || 1;
  return { to: [lastFold, box, full], transition: { ...travel, duration: total, times: [0, travel.duration / total, 1] } };
}

function pick<T, U>(cond: boolean, yes: T, no: U) {
  return cond ? yes : no;
}

/** Entrance start: the rise keeps the dialog palette's lift, `fade` only opacity; both start unclipped. */
function enterFrom(entrance: "rise" | "fade", clip: string) {
  const rise = entrance === "rise" ? { y: 12, scaleX: 0.98, scaleY: 0.98 } : {};
  return { opacity: 0, clipPath: clip, ...rise };
}

/**
 * Lets a dialog shrink into `target` and grow back without unmounting, so scroll and state survive.
 * The panel is clipped down to the target rect (its own surface becomes the pill: no scale, no opacity,
 * so text is never stretched). Clip, content and dim share one symmetric ease-in-out clock (no burst, no
 * overshoot). The panel stays fully opaque for the whole travel and trades places with the pill on a single
 * frame where both are identical (the panel carries a face copy of the pill's row): on landing when folding,
 * on the click when expanding.
 */
export function useModalFold(open: boolean, target: FoldTarget | null, restRadius: number, entrance: "rise" | "fade") {
  const reduce = useReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);
  // Measured once, at rest, when the fold starts: later reads would include the running clip.
  const restRect = useRef<DOMRect | null>(null);
  if (!target) restRect.current = null;
  else if (!restRect.current && panelRef.current) restRect.current = panelRef.current.getBoundingClientRect();
  const folded = target != null && restRect.current != null;
  const foldedOnce = useRef(false);
  if (!open) foldedOnce.current = false;
  else if (folded) foldedOnce.current = true;

  const faceRect = useRef<{ left: number; top: number; w: number; h: number; from: { x: number; y: number } } | null>(null);
  if (!open) faceRect.current = null;

  const fade = motionDuration(reduce, overlayFadeTransition);
  const lastFold = useRef("");
  const panel = motionDuration(reduce, overlayPanelTransition);
  const travel = exitTransition(reduce, overlaySettleTransition);
  const land = { duration: 0, delay: travel.duration };
  // Windows on the travel clock: the face (a copy of the pill's row, kept in the panel under the content)
  // takes over as the content clears, so the body never reads empty.
  const win = (from: number, to: number) => ({ ...travel, delay: travel.duration * from, duration: travel.duration * (to - from) });
  const rest = restRect.current;
  const geo = foldGeometry(rest, target);
  if (folded && geo.face) faceRect.current = geo.face;
  const foldClip = clipFor(geo.panel, target, restRadius);
  if (folded) lastFold.current = foldClip;
  const clip = clipMotion({ folded, once: foldedOnce.current, foldClip, lastFold: lastFold.current, radius: restRadius }, travel, fade);
  const from = faceRect.current?.from ?? { x: 0, y: 0 };
  return {
    panelRef,
    folded,
    faceRect: faceRect.current,
    faceAnimate: folded ? { opacity: 1, x: 0, y: 0 } : { opacity: 0, ...from },
    faceTransition: { opacity: pick(folded, win(0, 0.4), win(0, 0.35)), x: travel, y: travel },
    panelInitial: enterFrom(entrance, clipFor(null, null, restRadius)),
    backdropAnimate: { opacity: Number(!folded) },
    backdropTransition: pick(foldedOnce.current, travel, fade),
    panelAnimate: { opacity: Number(!folded), y: folded ? geo.shift : 0, scaleX: 1, scaleY: 1, clipPath: clip.to },
    panelTransition: { ...panel, clipPath: clip.transition, ...(foldedOnce.current ? { y: travel } : {}), opacity: pick(folded, land, foldedOnce.current ? { duration: 0 } : fade) },
    // The body shrinks with the clip (transform only, same clock) and stays readable past half travel; the face
    // already sits opaque under the content's own surface and shows once that clears.
    contentAnimate: folded ? { opacity: 0, scale: geo.squeeze, x: -from.x, y: -from.y } : { opacity: 1, scale: 1, x: 0, y: 0 },
    // Expanding: the content waits until the face has nearly cleared, so the two never stack over a card.
    contentTransition: {
      scale: travel,
      x: travel,
      y: travel,
      opacity: pick(folded, win(0.5, 0.8), { ...fade, delay: travel.duration * 0.24 }),
    },
  };
}
