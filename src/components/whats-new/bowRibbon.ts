// A procedural satin bow. Each side is one length of ribbon in 3D: a loop through the knot and a tail.
// Pulling shrinks the loop and the length it gives up runs out into the tail, so untying is the same
// curve math as resting. Every segment is lit from its real surface normal and drawn back to front.

type V2 = { x: number; y: number };
type V3 = { x: number; y: number; z: number };
type Ribbon = { c: V3[]; b: V3[]; h: number[]; ao: number[] };
type Quad = { z: number; pts: number[]; g: number[]; stops: string[] };

export type BowSide = {
  /** Loop size: 1 tied, 0 pulled through the knot. */
  loop: number;
  /** Loop axis angle in degrees (screen space, y down). */
  angle: number;
  /** Extra droop at the loop tip, px. */
  droop: number;
  /** Breathing scale on the loop's height. */
  puff: number;
  /** Tail direction in degrees, its rest length in px, and a sideways bow in px. */
  tailAngle: number;
  tailRest: number;
  tailBend: number;
  /** How far the twist along the tail has rolled, in radians. */
  twist: number;
};

export type BowPose = {
  knot: V2;
  left: BowSide;
  right: BowSide;
  knotScale: number;
  knotAlpha: number;
  /** Once untied, the two loose ribbons slide off: offset px, spread px. */
  slide: number;
  spread: number;
  /** Whole-bow fade, applied by the caller to the canvas so overlapping quads never show their seams. */
  alpha: number;
};

const LOOP_RIBBON = 30;
const TAIL_RIBBON = 23;
const LOOP_REACH = 62;
const LOOP_HEIGHT = 30;
// How far each loop rolls toward the viewer, so its opening shows like a real bow's.
const LOOP_ROLL = 0.95;
const LOOP_SAMPLES = 150;
const TAIL_SAMPLES = 90;
const FEED = 0.42;
const CUT = 13;
const EDGES = [-1, -0.5, 0, 0.5, 1];

const SHADOW = [192, 92, 124];
const BASE = [247, 196, 208];
const SHEEN = [255, 242, 245];
const LIGHT = norm({ x: -0.35, y: -0.6, z: 0.75 });
const HALF = norm({ x: LIGHT.x, y: LIGHT.y, z: LIGHT.z + 1 });

function norm(v: V3): V3 {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}
const add = (a: V3, b: V3, k = 1): V3 => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
const mul = (a: V3, k: number): V3 => ({ x: a.x * k, y: a.y * k, z: a.z * k });
const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: V3, b: V3): V3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Satin: soft diffuse from a pink shadow to the base, then a broad sheen and a tighter glint toward near white. */
function satin(n: V3, ao: number) {
  const back = n.z < 0;
  const f = back ? mul(n, -1) : n;
  const d = Math.max(0, dot(f, LIGHT));
  const hv = Math.max(0, dot(f, HALF));
  const spec = Math.min(1, Math.pow(hv, 10) * 0.5 + Math.pow(hv, 60) * 0.35);
  const lit = (0.2 + 0.8 * d) * ao * (back ? 0.72 : 1);
  const ch = (i: number) => {
    const c = SHADOW[i] + (BASE[i] - SHADOW[i]) * Math.min(1, lit);
    return Math.round(c + (SHEEN[i] - c) * spec);
  };
  return `rgb(${ch(0)},${ch(1)},${ch(2)})`;
}

function tangents(c: V3[]) {
  return c.map((_, i) => {
    const a = c[Math.max(0, i - 1)];
    const b = c[Math.min(c.length - 1, i + 1)];
    return norm({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z });
  });
}

function curveLength(c: V3[]) {
  let l = 0;
  for (let i = 1; i < c.length; i++) l += Math.hypot(c[i].x - c[i - 1].x, c[i].y - c[i - 1].y, c[i].z - c[i - 1].z);
  return l;
}

/** Splits a ribbon into quads, each shaded across its width with a slight cup so it never reads flat. */
function pushQuads(out: Quad[], r: Ribbon) {
  const t = tangents(r.c);
  const b = r.b.map((v, i) => norm(add(v, t[i], -dot(v, t[i]))));
  for (let i = 0; i < r.c.length - 1; i++) {
    const p = r.c[i];
    const q = r.c[i + 1];
    const bp = b[i];
    const bq = b[i + 1];
    const hp = r.h[i];
    const hq = r.h[i + 1];
    const n = norm(cross(t[i], bp));
    const stops = EDGES.map((e) => satin(norm(add(mul(n, Math.cos(e * 0.4)), bp, Math.sin(e * 0.4))), r.ao[i]));
    const x0 = p.x - bp.x * hp;
    const y0 = p.y - bp.y * hp;
    const x1 = p.x + bp.x * hp;
    const y1 = p.y + bp.y * hp;
    out.push({
      z: (p.z + q.z) / 2,
      pts: [x0, y0, x1, y1, q.x + bq.x * hq, q.y + bq.y * hq, q.x - bq.x * hq, q.y - bq.y * hq],
      g: [x0, y0, x1, y1],
      stops,
    });
  }
}

function drawQuads(ctx: CanvasRenderingContext2D, quads: Quad[]) {
  quads.sort((a, b) => a.z - b.z);
  ctx.globalAlpha = 1;
  ctx.lineWidth = 0.5;
  ctx.lineJoin = "round";
  for (const q of quads) {
    const g = ctx.createLinearGradient(q.g[0], q.g[1], q.g[2], q.g[3]);
    q.stops.forEach((s, k) => g.addColorStop(k / (q.stops.length - 1), s));
    ctx.fillStyle = g;
    ctx.strokeStyle = g;
    const p = q.pts;
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    ctx.lineTo(p[2], p[3]);
    ctx.lineTo(p[4], p[5]);
    ctx.lineTo(p[6], p[7]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function loopRibbon(k: V3, side: BowSide, dir: -1 | 1): Ribbon {
  const s = side.loop;
  const reach = LOOP_REACH * s;
  const height = LOOP_HEIGHT * Math.pow(s, 0.8) * side.puff;
  const ang = (side.angle * Math.PI) / 180;
  const a = norm({ x: Math.cos(ang), y: Math.sin(ang), z: 0.3 });
  let up: V3 = { x: Math.sin(ang), y: -Math.cos(ang), z: 0 };
  if (up.y > 0) up = mul(up, -1);
  up = norm(add(up, a, -dot(up, a)));
  let out = cross(a, up);
  if (out.z < 0) out = mul(out, -1);
  const v = norm(add(mul(up, Math.cos(LOOP_ROLL)), out, Math.sin(LOOP_ROLL)));
  const w = norm(add(mul(out, Math.cos(LOOP_ROLL)), up, -Math.sin(LOOP_ROLL)));
  const c: V3[] = [];
  const b: V3[] = [];
  const h: number[] = [];
  const ao: number[] = [];
  for (let i = 0; i <= LOOP_SAMPLES; i++) {
    const th = (i / LOOP_SAMPLES) * Math.PI * 2;
    const along = (1 - Math.cos(th)) / 2;
    const sin = Math.sin(th);
    const y = height * sin * (0.4 + 0.6 * along) * (sin > 0 ? 1.05 : 0.85) - side.droop * s * along * along;
    c.push(add(add(k, a, reach * along), v, y));
    // A small roll through the loop so the band turns as it goes round, the way satin does.
    b.push(add(w, a, 0.25 * sin * dir));
    h.push((LOOP_RIBBON / 2) * (0.2 + 0.8 * smooth(0, 0.42, along)) * Math.min(1, s * 2.2));
    ao.push(0.7 + 0.3 * smooth(0, 0.5, along));
  }
  return { c, b, h, ao };
}

function tailRibbon(start: V3, side: BowSide, extra: number, dir: -1 | 1): Ribbon {
  const len = side.tailRest + extra;
  const ang = (side.tailAngle * Math.PI) / 180;
  const hang = Math.min(0.5, extra / 170);
  const c: V3[] = [];
  const b: V3[] = [];
  const h: number[] = [];
  const ao: number[] = [];
  for (let i = 0; i <= TAIL_SAMPLES; i++) {
    const v = i / TAIL_SAMPLES;
    const dx = Math.cos(ang) * (1 - hang * v * v);
    const dy = Math.sin(ang) * (1 - hang * v * v) + hang * v * v;
    const bend = Math.sin(Math.PI * v) * side.tailBend * dir;
    c.push({ x: start.x + dx * len * v - dy * bend * 0.6, y: start.y + dy * len * v + dx * bend * 0.6, z: start.z - 6 * v });
    const roll = side.twist + v * Math.PI * 0.85;
    b.push({ x: -dy * Math.cos(roll), y: dx * Math.cos(roll), z: Math.sin(roll) });
    h.push((TAIL_RIBBON / 2) * (0.55 + 0.45 * smooth(0, 0.18, v)));
    ao.push(0.78 + 0.22 * smooth(0, 0.3, v));
  }
  return { c, b, h, ao };
}

/** Erases past a slanted line at the tail's end, like a ribbon cut on the bias with scissors. */
function cutTail(ctx: CanvasRenderingContext2D, r: Ribbon, dir: -1 | 1) {
  const i = r.c.length - 1;
  const e = r.c[i];
  const p = r.c[i - 1];
  const tl = Math.hypot(e.x - p.x, e.y - p.y) || 1;
  const t = { x: (e.x - p.x) / tl, y: (e.y - p.y) / tl };
  const n = { x: -t.y * dir, y: t.x * dir };
  const hw = r.h[i] + 3;
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(e.x + n.x * hw + t.x * 3, e.y + n.y * hw + t.y * 3);
  ctx.lineTo(e.x + n.x * hw, e.y + n.y * hw);
  ctx.lineTo(e.x - n.x * hw - t.x * CUT, e.y - n.y * hw - t.y * CUT);
  ctx.lineTo(e.x - n.x * hw + t.x * 3, e.y - n.y * hw + t.y * 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawKnot(ctx: CanvasRenderingContext2D, k: V2, scale: number, alpha: number) {
  if (alpha <= 0.01 || scale <= 0.01) return;
  const w = 9 * scale;
  const h = 10 * scale;
  // Pinched at the waist: the band wrapping the loops is drawn in tight where it ties.
  const pinch = 1.6 * scale;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(k.x - w, k.y - h);
  ctx.bezierCurveTo(k.x - w * 0.2, k.y - h - 2 * scale, k.x + w * 0.2, k.y - h - 2 * scale, k.x + w, k.y - h);
  ctx.bezierCurveTo(k.x + w - pinch, k.y - h * 0.3, k.x + w - pinch, k.y + h * 0.3, k.x + w, k.y + h);
  ctx.bezierCurveTo(k.x + w * 0.2, k.y + h + 1.5 * scale, k.x - w * 0.2, k.y + h + 1.5 * scale, k.x - w, k.y + h);
  ctx.bezierCurveTo(k.x - w + pinch, k.y + h * 0.3, k.x - w + pinch, k.y - h * 0.3, k.x - w, k.y - h);
  ctx.closePath();
  const v = ctx.createLinearGradient(0, k.y - h, 0, k.y + h);
  v.addColorStop(0, "rgb(250,214,224)");
  v.addColorStop(0.35, "rgb(255,240,244)");
  v.addColorStop(0.7, "rgb(238,170,190)");
  v.addColorStop(1, "rgb(196,98,128)");
  ctx.fillStyle = v;
  ctx.fill();
  const s = ctx.createLinearGradient(k.x - w, 0, k.x + w, 0);
  s.addColorStop(0, "rgba(176,74,108,0.45)");
  s.addColorStop(0.3, "rgba(176,74,108,0)");
  s.addColorStop(0.75, "rgba(176,74,108,0)");
  s.addColorStop(1, "rgba(176,74,108,0.4)");
  ctx.fillStyle = s;
  ctx.fill();
  // Soft gathers running into the pinch.
  ctx.strokeStyle = "rgba(186,86,118,0.35)";
  ctx.lineWidth = 0.8;
  ctx.lineCap = "round";
  for (const f of [-0.45, 0.4]) {
    ctx.beginPath();
    ctx.moveTo(k.x + w * f, k.y - h * 0.85);
    ctx.quadraticCurveTo(k.x + w * f * 0.4, k.y, k.x + w * f, k.y + h * 0.85);
    ctx.stroke();
  }
}

export function drawBow(ctx: CanvasRenderingContext2D, pose: BowPose, tag?: V2) {
  const { knot } = pose;
  const quads: Quad[] = [];
  const tails: { r: Ribbon; dir: -1 | 1 }[] = [];
  const shadows: Ribbon[] = [];
  for (const { s, dir } of [
    { s: pose.left, dir: -1 as const },
    { s: pose.right, dir: 1 as const },
  ]) {
    const k = { x: knot.x + dir * pose.spread, y: knot.y + pose.slide, z: 0 };
    const rest = curveLength(loopRibbon(k, { ...s, loop: 1, puff: 1, droop: 0 }, dir).c);
    const loop = s.loop > 0.015 ? loopRibbon(k, s, dir) : null;
    const given = rest - (loop ? curveLength(loop.c) : 0);
    const tail = tailRibbon({ x: k.x + dir * 3, y: k.y + 5, z: -4 }, s, Math.max(0, given) * FEED, dir);
    if (loop) {
      pushQuads(quads, loop);
      shadows.push(loop);
    }
    pushQuads(quads, tail);
    shadows.push(tail);
    tails.push({ r: tail, dir });
  }

  ctx.save();
  ctx.filter = "blur(5px)";
  ctx.globalAlpha = 0.26;
  ctx.strokeStyle = "#3a0610";
  ctx.lineCap = "round";
  ctx.lineWidth = 14;
  for (const r of shadows) {
    ctx.beginPath();
    r.c.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x + 2, p.y + 6) : ctx.lineTo(p.x + 2, p.y + 6)));
    ctx.stroke();
  }
  ctx.restore();

  if (tag && pose.knotAlpha > 0.01) {
    ctx.globalAlpha = pose.knotAlpha;
    ctx.strokeStyle = "#f1e4c4";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(knot.x + 5, knot.y + 7);
    ctx.quadraticCurveTo(knot.x + 10, tag.y - 6, tag.x, tag.y);
    ctx.stroke();
  }

  drawQuads(ctx, quads);
  for (const { r, dir } of tails) cutTail(ctx, r, dir);
  drawKnot(ctx, { x: knot.x, y: knot.y + pose.slide }, pose.knotScale, pose.knotAlpha);
  ctx.globalAlpha = 1;
}

/** Progress 0 rest, HOVER while tugged, 1 off. */
export const BOW_HOVER = 0.36;

export function poseAt(p: number, time: number, knot: V2, wobble: boolean): BowPose {
  const tug = Math.min(1, Math.max(0, p / BOW_HOVER));
  const off = Math.min(1, Math.max(0, (p - BOW_HOVER) / (1 - BOW_HOVER)));
  const pulled = 1 - smooth(0, 0.62, off);
  const w = wobble ? 1 : 0;
  const side = (dir: -1 | 1, give: number, phase: number): BowSide => ({
    loop: (1 - give * tug) * pulled,
    angle: (dir < 0 ? 213 : -33) + dir * give * 16 * tug + w * 1.4 * Math.sin(time * 1.3 + phase),
    droop: 4 + 6 * give * tug,
    puff: 1 + w * 0.03 * Math.sin(time * 1.7 + phase),
    tailAngle: dir < 0 ? 124 + 6 * tug : 56 - 18 * give * tug,
    tailRest: dir < 0 ? 62 : 68,
    tailBend: 6 + w * 2 * Math.sin(time * 1.1 + phase),
    twist: 0.25 + phase * 0.2 + 0.5 * tug + 1.4 * off,
  });
  const slide = smooth(0.6, 1, off);
  return {
    knot,
    left: side(-1, 0.14, 0),
    right: side(1, 0.48, 1.3),
    knotScale: 1 + 0.08 * tug - 0.45 * smooth(0.3, 0.7, off),
    knotAlpha: 1 - smooth(0.55, 0.72, off),
    slide: 26 * slide,
    spread: 14 * slide,
    alpha: 1 - smooth(0.7, 1, off),
  };
}
