/** Title bar window controls the viewer chrome and drag strip must leave free. */
export const WINDOW_CONTROLS_RESERVE_PX = 148;

const STAGE_TOP = 100;
const STAGE_BOTTOM = 84;
const PEEK = 56;
const SLIDE_GAP = 24;
const NEIGHBOR_SCALE = 0.86;
const NEIGHBOR_OPACITY = 0.45;
const SLIDE_RADIUS = 12;

export type Size = { w: number; h: number };
export type Rect = Size & { x: number; y: number };
export type Slot = { x: number; scale: number; opacity: number };
export type Zoom = { z: number; x: number; y: number };

export const NO_ZOOM: Zoom = { z: 1, x: 0, y: 0 };

const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Small shots grow to fill a big window, but a tiny crop (an icon) stays recognizably small instead of a smear. */
export const MAX_UPSCALE = 4;

/** Where a slide sits when current: fills the stage, up to 4x its CSS size; unknown size is 16:9 at full width. */
export function fitRect(nat: Size | null, view: Size, dpr: number): Rect {
  const maxW = Math.max(1, view.w - 2 * (PEEK + SLIDE_GAP));
  const maxH = Math.max(1, view.h - STAGE_TOP - STAGE_BOTTOM);
  const css = nat && nat.w > 0 && nat.h > 0 ? { w: nat.w / dpr, h: nat.h / dpr } : { w: maxW, h: (maxW * 9) / 16 };
  const s = Math.min(maxW / css.w, maxH / css.h, MAX_UPSCALE);
  const w = css.w * s;
  const h = css.h * s;
  return { w, h, x: (view.w - w) / 2, y: STAGE_TOP + (maxH - h) / 2 };
}

/**
 * Every slide is laid out at its own fit rect, centered on the same point, so a slot is just a
 * shift and a scale from there. `fitW(o)` is the fit width of the slide at offset `o`.
 */
export function slotFor(d: number, fitW: (o: number) => number): Slot {
  if (d === 0) return { x: 0, scale: 1, opacity: 1 };
  const side = Math.sign(d);
  let x = fitW(0) / 2 + SLIDE_GAP;
  for (let o = side; o !== d; o += side) x += fitW(o) * NEIGHBOR_SCALE + SLIDE_GAP;
  x += (fitW(d) * NEIGHBOR_SCALE) / 2;
  return { x: side * x, scale: NEIGHBOR_SCALE, opacity: Math.abs(d) === 1 ? NEIGHBOR_OPACITY : 0 };
}

/** Click zones from the window edge to the current slide's edge, as tall as the slide. */
export function sideZones(fit: Rect, view: Size): { prev: Rect; next: Rect } {
  const right = fit.x + fit.w;
  return {
    prev: { x: 0, y: fit.y, w: fit.x, h: fit.h },
    next: { x: right, y: fit.y, w: Math.max(0, view.w - right), h: fit.h },
  };
}

/**
 * One frame of the open/close morph from thumb rect `t` to fit rect `f`. The outer box scales
 * non-uniformly; the inner image counter-scales so it never stretches, cropped like the thumb at p=0.
 */
export function morphFrame(t: Rect, f: Rect, p: number, fromRadius: number) {
  const sx = lerp(t.w, f.w, p) / f.w;
  const sy = lerp(t.h, f.h, p) / f.h;
  const cx = lerp(t.x + t.w / 2, f.x + f.w / 2, p);
  const cy = lerp(t.y + t.h / 2, f.y + f.h / 2, p);
  const u = lerp(Math.max(t.w / f.w, t.h / f.h), 1, p);
  const r = lerp(fromRadius, SLIDE_RADIUS, p);
  return {
    tx: cx - (f.x + f.w / 2),
    ty: cy - (f.y + f.h / 2),
    sx,
    sy,
    ix: u / sx,
    iy: u / sy,
    radius: `${r / sx}px / ${r / sy}px`,
  };
}

/** Zoom that shows the image at 1:1 physical pixels, relative to fit. */
export function actualZoom(nat: Size | null, fit: Size, dpr: number): number {
  return nat ? nat.w / dpr / fit.w : 1;
}

/** Pan stops where an image edge meets the fit rect edge, so the zoomed image always covers it. */
export function clampPan(v: Zoom, fit: Size): Zoom {
  const mx = (fit.w * v.z - fit.w) / 2;
  const my = (fit.h * v.z - fit.h) / 2;
  return { z: v.z, x: clamp(v.x, -mx, mx), y: clamp(v.y, -my, my) };
}

/** Zooms to `nextZ` keeping the point `at` (relative to the fit center) under the cursor. */
export function zoomAt(cur: Zoom, nextZ: number, at: { x: number; y: number }, fit: Size, maxZ: number): Zoom {
  const z = clamp(nextZ, 1, Math.max(1, maxZ));
  if (z === 1) return NO_ZOOM;
  const k = z / cur.z;
  return clampPan({ z, x: at.x - (at.x - cur.x) * k, y: at.y - (at.y - cur.y) * k }, fit);
}

const WHEEL_STEP_PX = 60;

/** Sideways wheel or swipe: one step per 60px of travel; the caller locks briefly after a step. */
export function wheelStep(acc: number, deltaX: number): { acc: number; step: -1 | 0 | 1 } {
  const next = acc + deltaX;
  if (Math.abs(next) < WHEEL_STEP_PX) return { acc: next, step: 0 };
  return { acc: 0, step: next > 0 ? 1 : -1 };
}
