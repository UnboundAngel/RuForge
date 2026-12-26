import { add, arc, DEG, densify, fast, goRound, hand, head, len, mul, polar, quad, rot, roundedLoop, sub, TAU } from "./synth";
import type { Fixture, Rand, XY } from "./synth";

type Drawn = { stroke: XY[]; prev?: XY[] };
type Gen = (r: Rand) => Drawn;
const C: XY = [400, 300];

const circle: Gen = (r) => {
  const rad = r.range(30, 180);
  const loop = densify(arc({ c: C, rx: rad, ry: rad * r.range(0.93, 1), tilt: r.range(0, TAU) }, 0, r.sign() * TAU));
  return { stroke: hand(goRound(loop, r(), r.range(-0.07, 0.22)), r, rad * r.range(0.008, 0.025)) };
};

const oval: Gen = (r) => {
  const rx = r.range(70, 240), ry = rx * r.range(0.45, 0.75);
  const [a, b] = r() < 0.5 ? [rx, ry] : [ry, rx];
  const loop = densify(arc({ c: C, rx: a, ry: b, tilt: r.range(-8, 8) * DEG }, 0, r.sign() * TAU));
  return { stroke: hand(goRound(loop, r(), r.range(-0.05, 0.2)), r, ry * r.range(0.01, 0.025)) };
};

const rect: Gen = (r) => {
  const w = r.range(80, 380), h = r.range(60, 300), tilt = r.range(-5, 5) * DEG;
  const corners: XY[] = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  if (r() < 0.5) corners.reverse();
  const loop = roundedLoop(corners.map((p) => add(C, rot(p, tilt))), Math.min(w, h) * r.range(0, 0.15));
  const start = r() < 0.5 ? 0 : w / 2 / (2 * (w + h));
  return { stroke: hand(goRound(loop, start, r.range(-0.05, 0.18)), r, Math.min(w, h) * r.range(0.004, 0.012)) };
};

function chord(r: Rand, min: number, max: number, nearAxis = false) {
  const L = r.range(min, max);
  const t = nearAxis ? r.range(1, 4) * DEG * r.sign() + Math.floor(r() * 4) * (Math.PI / 2) : r.range(0, TAU);
  const dir = polar(t);
  return { L, dir, a: add(C, mul(dir, -L / 2)), b: add(C, mul(dir, L / 2)), n: [-dir[1], dir[0]] as XY };
}

const line = (nearAxis: boolean): Gen => (r) => {
  const { L, a, b, n } = chord(r, 60, 600, nearAxis);
  return { stroke: hand(quad(a, add(mul(add(a, b), 0.5), mul(n, L * r.range(-0.04, 0.04))), b), r, L * 0.004) };
};

type HeadStyle = "hook" | "v" | "two" | "two-rev" | "two-leg";

/** Shaft points a..b ending in `dir`, then a head in the given style. */
function withHead(shaft: XY[], dir: XY, style: HeadStyle, r: Rand): Drawn {
  const b = shaft[shaft.length - 1], L = len(sub(b, shaft[0]));
  const leg = L * r.range(0.14, 0.3), t = r.range(22, 42), side = r.sign();
  const wob = L * 0.005;
  if (style === "hook") return { stroke: hand([...shaft, head(b, dir, leg, side * t)], r, wob) };
  if (style === "v") return { stroke: hand([...shaft, head(b, dir, leg, side * t), b, head(b, dir, leg, -side * t * r.range(0.8, 1.2))], r, wob) };
  const off: XY = [r.range(-0.12, 0.12) * leg, r.range(-0.12, 0.12) * leg];
  const prev = hand(style === "two-rev" ? [...shaft].reverse() : shaft, r, wob);
  const legs = style === "two-leg" ? [b, head(b, dir, leg, t)] : [head(b, dir, leg, t), b, head(b, dir, leg, -t)];
  return { prev, stroke: hand(legs.map((p) => add(p, off)), r, 0.3) };
}

const straightArrow = (style: HeadStyle): Gen => (r) => {
  const { a, b, dir } = chord(r, 90, 420);
  return withHead([a, b], dir, style, r);
};

const curvedArrow = (style: HeadStyle): Gen => (r) => {
  const { L, a, b, n } = chord(r, 100, 450);
  const c = add(mul(add(a, b), 0.5), mul(n, L * r.range(0.3, 0.85) * r.sign()));
  return withHead(quad(a, c, b), sub(b, c), style, r);
};

type FastStyle = "hook" | "v" | "curved" | "two";

/** A quick mouse arrow pointing along compass direction k (0..7): sparse points, short barbs at 20 to 60 degrees. */
const fastArrow = (style: FastStyle, k: number): Gen => (r) => {
  const dir = polar((k * 45 + r.range(-8, 8)) * DEG), n: XY = [-dir[1], dir[0]];
  const L = r.range(90, 380), a = add(C, mul(dir, -L / 2)), b = add(C, mul(dir, L / 2));
  const shaft = style === "curved" ? quad(a, add(mul(add(a, b), 0.5), mul(n, L * r.range(0.15, 0.4) * r.sign())), b) : [a, b];
  const end = sub(b, shaft[shaft.length - 2]);
  // One-stroke barbs stop at 55: a px of pointer noise on a short barb adds up to 5, and past 60 an underline's end flick has the same shape.
  const leg = L * r.range(0.08, 0.22), t = r.range(20, style === "two" ? 60 : 55), side = r.sign(), gap = r.range(8, 28);
  const h1 = head(b, end, leg, side * t), h2 = head(b, end, leg * r.range(0.8, 1.2), -side * t * r.range(0.8, 1.2));
  if (style === "two") {
    const off: XY = [r.range(-0.15, 0.15) * leg, r.range(-0.15, 0.15) * leg];
    const prev = fast([r() < 0.5 ? shaft : [...shaft].reverse()], r, gap);
    return { prev, stroke: fast([[h1, b], [b, h2]].map((s) => s.map((p) => add(p, off))), r, gap / 3) };
  }
  return { stroke: fast(style === "v" ? [shaft, [b, h1], [h1, b], [b, h2]] : [shaft, [b, h1]], r, gap) };
};

const FAST = (["hook", "v", "curved", "two"] as const).flatMap((s) =>
  [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [`fast-${s}-${k}`, "arrow", fastArrow(s, k), { curved: s === "curved", merged: s === "two" }] as const),
);

/** The curved arrow in the plan's screenshot 11, traced by eye in image px: shaft, then a retraced V head. */
const screenshot11: Gen = (r) => {
  const shaft: XY[] = [[36, 68], [42, 61], [49, 53], [57, 46], [66, 40], [76, 36], [86, 34], [95, 35], [103, 39], [109, 44], [113, 50], [117, 58]];
  return { stroke: hand([...shaft, [104, 44], [117, 58], [128, 44]], r, 0.4, 2) };
};

export const POSITIVES: (readonly [string, Fixture["expect"], Gen, { curved?: boolean; merged?: boolean }?])[] = [
  ...[1, 2, 3, 4, 5, 6].map((i) => [`circle-${i}`, "circle", circle] as const),
  ...[1, 2, 3, 4].map((i) => [`oval-${i}`, "ellipse", oval] as const),
  ...[1, 2, 3, 4, 5].map((i) => [`rect-${i}`, "rect", rect] as const),
  ...[1, 2, 3, 4].map((i) => [`line-${i}`, "line", line(false)] as const),
  ["line-near-h", "line", line(true)],
  ["line-near-v", "line", line(true)],
  ...(["hook", "hook", "v", "v"] as const).map((s, i) => [`arrow-${s}-${i + 1}`, "arrow", straightArrow(s)] as const),
  ...(["two", "two", "two-rev", "two-leg"] as const).map((s, i) => [`arrow-${s}-${i + 1}`, "arrow", straightArrow(s), { merged: true }] as const),
  ...(["hook", "hook", "v", "v", "hook"] as const).map((s, i) => [`curved-${s}-${i + 1}`, "arrow", curvedArrow(s), { curved: true }] as const),
  ["curved-two-1", "arrow", curvedArrow("two"), { curved: true, merged: true }],
  ["curved-screenshot-11", "arrow", screenshot11, { curved: true }],
  ...FAST,
];
