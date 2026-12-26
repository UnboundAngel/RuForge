/** The rail download button's drawing: an arrow over a line that swoops down, becomes the ring around the
 *  thumbnail, fills, and unwinds back. Pure functions in the button's own 40px box. */
import { clamp, cutBelow, inOut, line, mix, outC, round, seg, type Pt } from "@/components/icons/blade/bladeMotion";

export const INTRO_S = 1.25;
export const OUTRO_S = 1.45;

const K = 0.8;
const O = 10.4;
const R = 18.75;
const REST_Y = O + 20.1 * K;
const ARROW = round([[9.6, 2, 1], [14.4, 2, 1], [14.4, 9.6], [19.2, 6.9, 0.6], [19.2, 11.5, 0.6], [12, 17.4, 0.8], [4.8, 11.5, 0.6], [4.8, 6.9, 0.6], [9.6, 9.6]])
  .map(([x, y]): Pt => [O + x * K, O + y * K]);

const REST = { wrap: 0, half: 7.6, thick: 2.4, flex: 0, gap: 1, faint: 1, fill: 0, warm: 0, pic: 0, picY: 20, drop: 0, stretch: 1, arrow: true };
export type GlyphFrame = typeof REST;

const outBack = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

export function introFrame(t: number): GlyphFrame {
  const lift = outC(seg(t, 0, 0.2));
  const fall = seg(t, 0.2, 0.46) ** 2.4;
  const hit = seg(t, 0.33, 0.47);
  const w = inOut(seg(t, 0.46, 1.08));
  return {
    ...REST,
    warm: seg(t, 0, 0.25),
    drop: mix(-2.4 * lift, 17, fall),
    stretch: 1 + 0.28 * Math.sin(Math.PI * seg(t, 0.18, 0.5)),
    arrow: t < 0.46,
    gap: 1 - outC(seg(t, 0.31, 0.38)),
    half: mix(7.6, 9.2, outC(hit)),
    thick: mix(2.4, 3.1, Math.sin(Math.PI * seg(t, 0.33, 0.8))) + 0.1 * w,
    flex: 2.8 * Math.sin(Math.PI * seg(t, 0.33, 0.66)),
    wrap: w,
    faint: mix(1, 0.22, seg(t, 0.86, 1.15)),
    pic: outC(seg(t, 0.78, 1.25)),
  };
}

export const loadingFrame = (fill: number): GlyphFrame => ({ ...introFrame(INTRO_S), fill });

/** `ok` 0 is the quiet ending of a cancel or failure. */
export function outroFrame(t: number, ok: 0 | 1): GlyphFrame {
  const w = 1 - inOut(seg(t, 0.22, 0.82));
  const up = seg(t, 0.8, 1.16);
  const z = seg(t, 0.8, 1.4);
  const gone = inOut(seg(t, 0.1, 0.52));
  return {
    ...REST,
    warm: ok * (1 - seg(t, 1.1, 1.45)),
    wrap: w,
    faint: mix(ok ? 1 : 0.22, 1, seg(t, 0.05, 0.4)),
    thick: 2.4 + 0.1 * w + 0.9 * ok * Math.sin(Math.PI * seg(t, 0, 0.3)),
    half: mix(9.2, 7.6, outC(up)),
    pic: 1 - gone,
    picY: mix(20, 33, gone),
    flex: 2.6 * Math.sin(Math.PI * seg(t, 0.62, 0.86)) - 1.5 * Math.sin(z * Math.PI * 3) * (1 - z) ** 2,
    drop: mix(17, 0, outBack(up)),
    stretch: 1 + 0.2 * Math.sin(Math.PI * up),
    arrow: t > 0.8,
    gap: outC(seg(t, 1.02, 1.2)),
  };
}

type Span = readonly [from: number, to: number];

/** A strip that is flat at wrap 0, a bowl at .5 and a closed ring at 1. Its ends never leave the button. */
function strip(q: GlyphFrame, [from, to]: Span, [slantFrom, slantTo]: Span = [0, 0]): string {
  const phi = Math.max(0.0001, q.wrap * Math.PI * 2);
  const half = mix(q.half, R, Math.sin((Math.min(1, q.wrap * 2) * Math.PI) / 2));
  const r = phi < Math.PI ? half / Math.sin(phi / 2) : R;
  const bottom = mix(REST_Y, 20 + R, inOut(clamp(q.wrap / 0.75)));
  const h = q.thick / 2 - 0.35;
  const at = (s: number, u: number): Pt => {
    const a = (s * phi) / 2;
    const flex = q.flex * Math.cos((clamp(s, -1, 1) * Math.PI) / 2) ** 2;
    return [20 + Math.sin(a) * (r + u), bottom - r + Math.cos(a) * (r + u) + flex];
  };
  const len = (r * phi) / 2;
  const N = 72;
  const top: Pt[] = [];
  const low: Pt[] = [];
  for (let i = 0; i <= N; i++) {
    const e = (slant: number, u: number) => (slant * u) / len;
    top.push(at(mix(from + e(slantFrom, h), to + e(slantTo, h), i / N), -h));
    low.unshift(at(mix(from - e(slantFrom, h), to - e(slantTo, h), i / N), h));
  }
  return line([...top, ...low]);
}

function arrowPath(q: GlyphFrame): string {
  if (!q.arrow) return "";
  const lip = REST_Y - 1.2 + q.flex;
  // The barbs fold down as they sink, or their tips would stick out of the line like ears.
  const fold = clamp((q.drop - 0.5) / 5) * 1.1;
  const sunk = ARROW.map(([x, y]): Pt => [x, 24.3 + (y - 24.3) * q.stretch + q.drop + Math.max(0, Math.abs(x - 20) - 1.92) * fold]);
  const pull = clamp((q.drop - 1) / 5);
  const narrow = mix(1, 0.72, clamp((q.stretch - 1) * 3));
  const poured = sunk.map(([x, y]): Pt => [20 + (x - 20) * narrow * (1 + pull * 0.5 * Math.exp(-Math.abs(lip - y) / 1.6)), y]);
  return line(cutBelow(poured, q.drop > 0.6 ? lip + 0.4 : 99));
}

export function glyphPaths(q: GlyphFrame): { base: string; fill: string; arrow: string } {
  const w = (q.gap * 0.88) / q.half;
  const mid = 1.2 / q.half;
  return {
    base: q.gap > 0.01 ? strip(q, [-1, mid - w], [0, 1]) + strip(q, [mid + w, 1], [1, 0]) : strip(q, [-1, 1]),
    fill: q.fill > 0.002 ? strip(q, [1 - 2 * Math.min(1, q.fill), 1]) : "",
    arrow: arrowPath(q),
  };
}

/** The short arc that spins while a download has no bytes yet. */
export const SPINNER_PATH = strip(loadingFrame(0), [1 - 2 * 0.28, 1]);
