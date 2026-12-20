/** Hand-drawn ink for the tip box, in screen pixels: the trail to what a tip is about, the loop around it, underlines. */

export type Box = { x: number; y: number; w: number; h: number };
type Pt = [number, number];

/** Same wobble every time for the same seed, so a tip that re-renders does not redraw a different hand. */
function rng(seed: number): () => number {
  let s = Math.max(1, Math.floor(seed)) % 2147483647;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const f = (n: number) => n.toFixed(1);

/** Catmull-Rom through the points as cubic Beziers, so a few wobbly points read as one pen stroke. */
function smooth(pts: Pt[]): string {
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    d += ` C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}

/** A loose ring drawn around a target: overshoots its start a little and drifts outward, like a quick circle by hand. */
function inkLoop(cx: number, cy: number, rx: number, ry: number, seed = 11): string {
  const r = rng(seed);
  const pts: Pt[] = [];
  const n = 32;
  const start = -2.3;
  const sweep = Math.PI * 2 * 1.1;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = start + sweep * t;
    const k = 1 + (r() - 0.5) * 0.04 + t * 0.06;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return smooth(pts);
}

/** An underline with a slight lift at the end; longer lines want more `points` so the wobble stays small-scale. */
export function inkUnder(x: number, y: number, w: number, seed = 5, points = 5): string {
  const r = rng(seed);
  const pts: Pt[] = [];
  const n = Math.max(2, points);
  for (let i = 0; i <= n; i++) pts.push([x + (w * i) / n, y + (r() - 0.5) * 2 - (i === n ? 2 : 0)]);
  return smooth(pts);
}

const LOOP_PAD_X = 14;
const LOOP_PAD_Y = 12;
/** Air between the note's edge and the first dot, and between the last dot and the loop. */
const START_GAP = 10;
const END_GAP = 8;
const MAX_BOW = 120;

export type InkTrail = { trail: string; loop: string };

/** Clear of the ring drawn around a step number, so the first dot sits just outside the pen ring. */
const RING_CLEAR = 24;
/** How far outside the card's left edge the trail climbs. */
const LANE_OUT = 14;

/**
 * A trail from a step's number inside a card to a target above the card. It leaves the number toward the card's
 * left edge, climbs straight up just outside that edge until it clears the card's top, so it crosses no text in the
 * card, then arcs over into the loop from below.
 */
export function inkMargin(from: Box, target: Box, card: Box, seed = 19): InkTrail {
  const fy = from.y + from.h / 2;
  const start: Pt = [from.x + from.w / 2 - RING_CLEAR, fy];
  const lane = card.x - LANE_OUT;
  const tc: Pt = [target.x + target.w / 2, target.y + target.h / 2];
  const rx = target.w / 2 + LOOP_PAD_X;
  const ry = target.h / 2 + LOOP_PAD_Y;
  const end: Pt = [tc[0], tc[1] + ry + END_GAP];
  const outY = fy - 26;
  const topY = Math.max(end[1] + 30, card.y - 6);
  const reach = Math.min(110, (topY - end[1]) * 0.6);
  return {
    trail:
      `M${f(start[0])} ${f(fy)} C${f(start[0] - 8)} ${f(fy)} ${f(lane)} ${f(fy - 8)} ${f(lane)} ${f(outY)}` +
      ` L${f(lane)} ${f(topY)}` +
      ` C${f(lane)} ${f(topY - reach)} ${f(end[0] - 70)} ${f(end[1] + 34)} ${f(end[0])} ${f(end[1])}`,
    loop: inkLoop(tc[0], tc[1], rx, ry, seed),
  };
}

/**
 * From the note's edge to the loop around the target, bowed upward so it reads as a thrown line, never a straight
 * connector. It ends on the loop's edge toward where it came from, so the dots and the ring never overlap.
 */
export function inkTrail(note: Box, target: Box, seed = 17): InkTrail {
  const nc: Pt = [note.x + note.w / 2, note.y + note.h / 2];
  const tc: Pt = [target.x + target.w / 2, target.y + target.h / 2];
  const dx = tc[0] - nc[0];
  const dy = tc[1] - nc[1];
  const dist = Math.hypot(dx, dy) || 1;
  const toEdge = Math.min(note.w / 2 / (Math.abs(dx) || 1e-6), note.h / 2 / (Math.abs(dy) || 1e-6));
  const start: Pt = [nc[0] + dx * toEdge + (dx / dist) * START_GAP, nc[1] + dy * toEdge + (dy / dist) * START_GAP];

  const len = Math.hypot(tc[0] - start[0], tc[1] - start[1]) || 1;
  let nx = -(tc[1] - start[1]) / len;
  let ny = (tc[0] - start[0]) / len;
  if (ny > 0) [nx, ny] = [-nx, -ny];
  const bow = Math.min(MAX_BOW, len * 0.28);
  const along = (t: number, b: number): Pt => [
    start[0] + (tc[0] - start[0]) * t + nx * b,
    start[1] + (tc[1] - start[1]) * t + ny * b,
  ];
  const c1 = along(0.3, bow);
  const c2 = along(0.75, bow * 0.8);

  const rx = target.w / 2 + LOOP_PAD_X;
  const ry = target.h / 2 + LOOP_PAD_Y;
  const th = Math.atan2(c2[1] - tc[1], c2[0] - tc[0]);
  const rr = (rx * ry) / Math.hypot(ry * Math.cos(th), rx * Math.sin(th)) + END_GAP;
  const end: Pt = [tc[0] + Math.cos(th) * rr, tc[1] + Math.sin(th) * rr];

  return {
    trail: `M${f(start[0])} ${f(start[1])} C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(end[0])} ${f(end[1])}`,
    loop: inkLoop(tc[0], tc[1], rx, ry, seed),
  };
}
