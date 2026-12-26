import { mulberry32 } from "@/lib/mulberry32";
import type { Box, Mark } from "../doc/markTypes";

export type RedactMark = Extract<Mark, { kind: "redact" }>;
type Rgb = readonly [number, number, number];
/** Cell colors, row-major, `cell` image px each; one extra row and column so bilinear reads never run off the end. */
type Grid = { rgb: Uint8Array; cw: number; ch: number; cell: number };

const SOLID: Rgb = [17, 17, 17];
/**
 * Spec 5.5 tinted Frosted toward the rect's average color. Even one averaged color says something about what was
 * under the box, so the frost is a fixed light gray range and the burn stays a function of seed and size alone.
 */
const FROST_LO: Rgb = [168, 174, 184];
const FROST_HI: Rgb = [222, 226, 232];
/** Frosted is the noise grid at 1/8 resolution, blended smooth. */
const FROST_SCALE = 8;

/** Whole px, so the burn replaces exact pixels and no fractional edge blends with the source. */
export function redactBox(m: RedactMark): Box {
  const x = Math.round(Math.min(m.x, m.x + m.w));
  const y = Math.round(Math.min(m.y, m.y + m.h));
  return { x, y, w: Math.round(Math.max(m.x, m.x + m.w)) - x, h: Math.round(Math.max(m.y, m.y + m.h)) - y };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function cellColor(mode: RedactMark["mode"], r: number): Rgb {
  if (mode === "solid") return SOLID;
  if (mode === "frosted") return [lerp(FROST_LO[0], FROST_HI[0], r), lerp(FROST_LO[1], FROST_HI[1], r), lerp(FROST_LO[2], FROST_HI[2], r)];
  const g = 40 + r * 80;
  return [g, g, g];
}

/** The seed and the box size are the only inputs: the source image never reaches this, so the burn holds none of it. */
function grid(m: RedactMark, u: number, w: number, h: number): Grid {
  const cell = Math.max(1, Math.round(4 * u)) * (m.mode === "frosted" ? FROST_SCALE : 1);
  const cw = Math.ceil(w / cell) + 1;
  const ch = Math.ceil(h / cell) + 1;
  const rand = mulberry32(m.seed);
  const rgb = new Uint8Array(cw * ch * 3);
  for (let i = 0; i < cw * ch; i++) rgb.set(cellColor(m.mode, rand()), i * 3);
  return { rgb, cw, ch, cell };
}

/** Per output column (or row): left cell and blend toward the next. Nearest for blocky modes, texel centers for Frosted like canvas smoothing. */
function axis(n: number, off: number, cell: number, smooth: boolean) {
  const idx = new Int32Array(n);
  const t = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const f = smooth ? Math.max(0, (k + off + 0.5) / cell - 0.5) : Math.floor((k + off) / cell);
    idx[k] = Math.floor(f);
    t[k] = f - idx[k];
  }
  return { idx, t };
}

/** Writes the part of the burn inside `clip` (image px, within the mark's box) into `out`, RGBA and opaque, `clip.w` wide. */
export function burnRedact(m: RedactMark, u: number, out: Uint8ClampedArray, clip: Box) {
  const b = redactBox(m);
  const g = grid(m, u, b.w, b.h);
  const smooth = m.mode === "frosted";
  const xs = axis(clip.w, clip.x - b.x, g.cell, smooth);
  const ys = axis(clip.h, clip.y - b.y, g.cell, smooth);
  const at = (cx: number, cy: number, c: number) => g.rgb[(cy * g.cw + cx) * 3 + c];
  for (let j = 0; j < clip.h; j++) {
    const cy = ys.idx[j];
    const ty = ys.t[j];
    for (let i = 0; i < clip.w; i++) {
      const cx = xs.idx[i];
      const tx = xs.t[i];
      const o = (j * clip.w + i) * 4;
      for (let c = 0; c < 3; c++) {
        out[o + c] = lerp(lerp(at(cx, cy, c), at(cx + 1, cy, c), tx), lerp(at(cx, cy + 1, c), at(cx + 1, cy + 1, c), tx), ty);
      }
      out[o + 3] = 255;
    }
  }
}

/** Editor preview: the cell grid as a tiny canvas, scaled up by the caller. Export never uses it. */
export function redactTile(m: RedactMark, u: number): { canvas: OffscreenCanvas; cell: number; smooth: boolean } | null {
  const b = redactBox(m);
  if (b.w < 1 || b.h < 1) return null;
  const g = grid(m, u, b.w, b.h);
  const canvas = new OffscreenCanvas(g.cw, g.ch);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const img = ctx.createImageData(g.cw, g.ch);
  for (let i = 0; i < g.cw * g.ch; i++) {
    img.data.set(g.rgb.subarray(i * 3, i * 3 + 3), i * 4);
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return { canvas, cell: g.cell, smooth: m.mode === "frosted" };
}
