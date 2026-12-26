// Seeded synthetic hand strokes until real ones are recorded (README.md). Self-contained so
// write.mjs can run it under plain node.
type XY = [number, number];
type Kind = "circle" | "ellipse" | "rect" | "line" | "arrow";
export type Fixture = { name: string; expect: Kind | null; curved?: boolean; merged?: boolean; stroke: XY[]; prev?: XY[] };

type Rand = { (): number; range: (a: number, b: number) => number; sign: () => number };

function rand(seed: number): Rand {
  let s = seed >>> 0;
  const r = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(r, { range: (a: number, b: number) => a + (b - a) * r(), sign: () => (r() < 0.5 ? -1 : 1) });
}

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const add = (a: XY, b: XY): XY => [a[0] + b[0], a[1] + b[1]];
const sub = (a: XY, b: XY): XY => [a[0] - b[0], a[1] - b[1]];
const mul = (a: XY, k: number): XY => [a[0] * k, a[1] * k];
const len = (a: XY) => Math.hypot(a[0], a[1]);
const unit = (a: XY) => mul(a, 1 / (len(a) || 1));
const rot = (a: XY, t: number): XY => [a[0] * Math.cos(t) - a[1] * Math.sin(t), a[0] * Math.sin(t) + a[1] * Math.cos(t)];
const polar = (t: number, r = 1): XY => [Math.cos(t) * r, Math.sin(t) * r];

/** Polyline at about 1 px spacing. */
function densify(pts: XY[]): XY[] {
  const out: XY[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const d = sub(pts[i], pts[i - 1]), n = Math.max(1, Math.ceil(len(d)));
    for (let k = 1; k <= n; k++) out.push(add(pts[i - 1], mul(d, k / n)));
  }
  return out;
}

type Ell = { c: XY; rx: number; ry: number; tilt: number };
const onEll = (e: Ell, t: number): XY => add(e.c, rot([Math.cos(t) * e.rx, Math.sin(t) * e.ry], e.tilt));
const arc = (e: Ell, a0: number, a1: number): XY[] =>
  Array.from({ length: 121 }, (_, i) => onEll(e, a0 + ((a1 - a0) * i) / 120));
const quad = (a: XY, c: XY, b: XY): XY[] =>
  Array.from({ length: 41 }, (_, i) => {
    const t = i / 40, s = 1 - t;
    return add(add(mul(a, s * s), mul(c, 2 * s * t)), mul(b, t * t));
  });

/** Closed polygon with corners rounded by radius r, starting mid-way along its first side. */
function roundedLoop(poly: XY[], r: number): XY[] {
  const n = poly.length, out: XY[] = [mul(add(poly[0], poly[1]), 0.5)];
  for (let i = 1; i <= n; i++) {
    const v = poly[i % n], inDir = unit(sub(v, poly[i - 1])), outDir = unit(sub(poly[(i + 1) % n], v));
    out.push(...(r > 0 ? quad(sub(v, mul(inDir, r)), v, add(v, mul(outDir, r))) : [v]));
  }
  out.push(out[0]);
  return densify(out);
}

/** A hand going round a dense loop from `start` (0..1) for 1 + extra turns (negative leaves a gap). */
function goRound(loop: XY[], start: number, extra: number): XY[] {
  const n = loop.length - 1, s = Math.floor(start * n);
  return Array.from({ length: Math.round(n * (1 + extra)) }, (_, i) => loop[(s + i) % n]);
}

/** Wobble across the path, uneven pointer spacing (speed changes), sensor jitter, 0.1 px rounding. */
function hand(path: XY[], r: Rand, wobble: number, step = r.range(1.5, 5)): XY[] {
  const d = densify(path), cum = [0];
  for (let i = 1; i < d.length; i++) cum.push(cum[i - 1] + len(sub(d[i], d[i - 1])));
  const L = cum[cum.length - 1];
  const [l1, l2, l3] = [L * r.range(0.3, 0.6), r.range(25, 60), r.range(40, 120)];
  const [p1, p2, p3] = [r.range(0, TAU), r.range(0, TAU), r.range(0, TAU)];
  const out: XY[] = [];
  let i = 0;
  for (let s = 0; ; s += step * (0.6 + 0.5 * Math.sin((TAU * s) / l3 + p3) + r() * 0.4)) {
    const end = s >= L;
    while (i < d.length - 1 && cum[i + 1] < Math.min(s, L)) i++;
    const tan = unit(sub(d[Math.min(i + 2, d.length - 1)], d[Math.max(i - 2, 0)]));
    const w = wobble * (Math.sin((TAU * s) / l1 + p1) + 0.6 * Math.sin((TAU * s) / l2 + p2));
    const p = add(add(d[end ? d.length - 1 : i], mul([-tan[1], tan[0]], w)), [r.range(-0.25, 0.25), r.range(-0.25, 0.25)]);
    out.push([Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]);
    if (end) return out;
  }
}

const head = (tip: XY, dir: XY, legLen: number, deg: number): XY => add(tip, mul(rot(mul(unit(dir), -1), deg * DEG), legLen));

/**
 * A fast mouse flick: one whole-px point every `gap` px or so of each piece. The pointer slows into a turn,
 * so piece ends land, give or take a px; nothing else does.
 */
function fast(pieces: XY[][], r: Rand, gap: number): XY[] {
  const out: XY[] = [pieces[0][0]];
  for (const piece of pieces) {
    const d = densify(piece);
    for (let i = Math.round(gap * r.range(0.4, 1)); i < d.length - gap * 0.4; i += Math.max(2, Math.round(gap * r.range(0.6, 1.4)))) out.push(d[i]);
    out.push(add(d[d.length - 1], [r.range(-1, 1), r.range(-1, 1)]));
  }
  return out.map(([x, y]) => [Math.round(x), Math.round(y)]);
}

export { add, arc, densify, fast, goRound, hand, head, len, mul, polar, quad, rand, rot, roundedLoop, sub, DEG, TAU };
export type { Rand, XY };
