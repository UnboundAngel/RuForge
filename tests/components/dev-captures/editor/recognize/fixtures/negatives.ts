import { add, arc, DEG, fast, goRound, hand, head, mul, polar, rot, roundedLoop, TAU } from "./synth";
import type { Fixture, Rand, XY } from "./synth";

type Drawn = { stroke: XY[]; prev?: XY[] };
const C: XY = [400, 300];
const at = (pts: XY[], s = 1): XY[] => pts.map((p) => add(C, mul(p, s)));
const curve = (n: number, f: (t: number) => XY): XY[] => Array.from({ length: n + 1 }, (_, i) => f(i / n));

const scribble = (r: Rand): Drawn => {
  const [f0, f1, f2, f3] = [r.range(1.3, 2.2), r.range(2.6, 3.9), r.range(1.1, 1.9), r.range(3.1, 4.3)];
  const pts = curve(400, (u) => {
    const t = u * TAU * 2;
    return [70 * Math.sin(f0 * t) + 35 * Math.sin(f1 * t + 1), 60 * Math.sin(f2 * t + 2) + 30 * Math.sin(f3 * t)];
  });
  return { stroke: hand(at(pts), r, 1) };
};

const hatch = (r: Rand): Drawn => ({
  stroke: hand(at(Array.from({ length: 8 }, (_, i): XY => [i % 2 ? 140 : 0, i * 14 + (i % 2 ? -20 : 0)])), r, 0.6),
});

/** Short stroke down, long stroke up; `turn` is how far the pen turns at the bottom. */
const check = (ratio: number, turn: number) => (r: Rand): Drawn => {
  const l1 = r.range(40, 60), d1 = polar(45 * DEG, l1);
  const corner = add(C, d1);
  return { stroke: hand([C, corner, add(corner, rot(mul(d1, ratio), -turn * DEG))], r, 0.5) };
};

/** Underline, then a tail turned `turn` degrees (a hook would be ~145 and up). */
const underlineTail = (turn: number) => (r: Rand): Drawn => {
  const end = add(C, [300, 0]);
  return { stroke: hand([C, end, add(end, rot([55, 0], -turn * DEG))], r, 1) };
};

const underlineCurl = (r: Rand): Drawn => {
  const end = add(C, [300, 0]);
  return { stroke: hand([C, ...arc({ c: add(end, [0, -16]), rx: 16, ry: 16, tilt: 0 }, Math.PI / 2, Math.PI / 2 - TAU * 1.2)], r, 0.8) };
};

const letterE = (r: Rand): Drawn => {
  const rad = 60, e = { c: C, rx: rad, ry: rad, tilt: 0 };
  return { stroke: hand([add(C, [-rad, 0]), ...arc(e, 0, -320 * DEG)], r, 1) };
};

const letterS = (r: Rand): Drawn => {
  const rad = 45;
  const top = arc({ c: add(C, [0, -rad]), rx: rad, ry: rad, tilt: 0 }, -30 * DEG, -270 * DEG);
  const bottom = arc({ c: add(C, [0, rad]), rx: rad, ry: rad, tilt: 0 }, -90 * DEG, 150 * DEG);
  return { stroke: hand([...top, ...bottom], r, 1) };
};

const poly = (pts: XY[], wobble: number) => (r: Rand): Drawn => ({ stroke: hand(at(pts), r, wobble) });

const spiral = (r: Rand): Drawn => ({
  stroke: hand(at(curve(300, (u) => polar(u * TAU * 2.5, 140 * (1 - 0.85 * u)))), r, 1),
});

const tiltedOval = (r: Rand): Drawn => ({
  stroke: hand(goRound(arc({ c: C, rx: 150, ry: 70, tilt: 40 * DEG }, 0, TAU), 0.2, 0.05), r, 1.5),
});

const triangle = (r: Rand): Drawn => ({
  stroke: hand(goRound(roundedLoop(at([[0, -90], [90, 70], [-90, 70]]), 0), 0, 0.04), r, 1),
});

/** Previous stroke is a shaft, but this one is a crossbar (T), not a head. */
const tee = (r: Rand): Drawn => ({
  prev: hand(at([[0, -120], [0, 120]]), r, 0.6),
  stroke: hand(at([[-50, 122], [50, 118]]), r, 0.5),
});

/** Previous stroke is a shaft; this V is a head shape drawn far from it. */
const farV = (r: Rand): Drawn => {
  const tip = add(C, [420, -160]), dir: XY = [1, 0];
  return { prev: hand(at([[0, 0], [250, 0]]), r, 0.6), stroke: hand([head(tip, dir, 40, 30), tip, head(tip, dir, 40, -30)], r, 0.4) };
};

/** Quick mouse version: corners at `pts`, turned to compass direction k, sparse in between. */
const fastPoly = (pts: XY[], k: number) => (r: Rand): Drawn => {
  const t = (k * 45 + r.range(-8, 8)) * DEG, s = r.range(0.8, 1.6);
  const v = pts.map((p) => add(C, rot(mul(p, s), t)));
  return { stroke: fast(v.slice(1).map((p, i) => [v[i], p]), r, r.range(8, 28)) };
};

const fastCircle = (r: Rand): Drawn => {
  const rad = r.range(40, 160);
  return { stroke: fast([goRound(arc({ c: C, rx: rad, ry: rad * r.range(0.9, 1), tilt: 0 }, 0, r.sign() * TAU), r(), r.range(0, 0.15))], r, r.range(8, 24)) };
};

const FAST_SHAPES: [string, XY[]][] = [
  ["check", [[0, 0], [35, 35], [125, -64]]],
  ["check-flat", [[0, 0], [30, 40], [110, -60]]],
  ["letter-v", [[-50, -80], [0, 80], [50, -80]]],
  ["letter-l", [[0, -100], [0, 100], [60, 100]]],
  ["letter-7", [[-50, -80], [50, -80], [-10, 90]]],
  ["letter-z", [[-50, -50], [50, -50], [-50, 50], [50, 50]]],
  ["zigzag", [[0, 0], [30, -45], [60, 0], [90, -45], [120, 0]]],
  ["underline-tail-100", [[0, 0], [300, 0], [290, -54]]],
  ["underline-tail-115", [[0, 0], [300, 0], [277, -50]]],
];

const FAST_NEGATIVES = FAST_SHAPES.flatMap(([name, pts]) =>
  [1, 6].map((k): [string, Fixture["expect"], (r: Rand) => Drawn] => [`neg-fast-${name}-${k}`, null, fastPoly(pts, k)]),
);

export const NEGATIVES: [string, Fixture["expect"], (r: Rand) => Drawn][] = [
  ...FAST_NEGATIVES,
  ...[1, 2, 3, 4].map((i): [string, Fixture["expect"], (r: Rand) => Drawn] => [`neg-fast-circle-${i}`, "circle", fastCircle]),
  ["neg-fast-scribble", null, (r) => ({ stroke: fast([scribble(r).stroke], r, 14) })],
  ["neg-scribble-1", null, scribble],
  ["neg-scribble-2", null, scribble],
  ["neg-hatch", null, hatch],
  ["neg-check-1", null, check(2.5, 105)],
  ["neg-check-2", null, check(2.2, 125)],
  ["neg-underline-tail-1", null, underlineTail(100)],
  ["neg-underline-tail-2", null, underlineTail(115)],
  ["neg-underline-curl", null, underlineCurl],
  ["neg-letter-e", null, letterE],
  ["neg-letter-s", null, letterS],
  ["neg-letter-z", null, poly([[-50, -50], [50, -50], [-50, 50], [50, 50]], 0.8)],
  ["neg-zigzag", null, poly([[0, 0], [30, -45], [60, 0], [90, -45], [120, 0], [150, -45], [180, 0]], 0.6)],
  ["neg-spiral", null, spiral],
  ["neg-letter-l", null, poly([[0, -100], [0, 100], [55, 100]], 0.8)],
  ["neg-retrace", null, poly([[0, 0], [200, 30], [4, 6]], 0.8)],
  ["neg-wave", null, poly(curve(80, (u) => [u * 300, 25 * Math.sin(u * TAU * 1.5)]), 0.5)],
  ["neg-tilted-oval", null, tiltedOval],
  ["neg-triangle", null, triangle],
  ["neg-two-stroke-tee", "line", tee],
  ["neg-two-stroke-far-v", null, farV],
];
