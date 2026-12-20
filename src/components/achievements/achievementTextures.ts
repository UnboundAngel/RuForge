import { lruSet } from "@/lib/lruMap";
import type { AchievementLook } from "./achievementCatalog";

/** Canvas textures behind every achievement face. Same engine and numbers as the Christmas promo art. */

type Ctx = CanvasRenderingContext2D;
type Fill = (x: Ctx, w: number, h: number) => void;
type Blob = [cx: number, cy: number, rx: number, ry: number, rot: number, color: string, alpha?: number];
type Stop = [number, string];

const TAU = Math.PI * 2;

function seeded(start: number) {
  let seed = start;
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function surface(w: number, h: number, dpr: number): Ctx {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * dpr));
  c.height = Math.max(1, Math.round(h * dpr));
  const x = c.getContext("2d")!;
  x.scale(dpr, dpr);
  return x;
}

const linear = (x0: number, y0: number, x1: number, y1: number, stops: Stop[]): Fill => (x, w, h) => {
  const g = x.createLinearGradient(x0 * w, y0 * h, x1 * w, y1 * h);
  for (const [o, c] of stops) g.addColorStop(o, c);
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
};

const radial = (cx: number, cy: number, r: number, stops: Stop[]): Fill => (x, w, h) => {
  const g = x.createRadialGradient(cx * w, cy * h, 0, cx * w, cy * h, r * Math.max(w, h));
  for (const [o, c] of stops) g.addColorStop(o, c);
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
};

function blobs(x: Ctx, w: number, h: number, list: Blob[], blur: number, dpr: number) {
  x.save();
  x.filter = `blur(${blur * dpr}px)`;
  for (const [cx, cy, rx, ry, rot, c, a = 1] of list) {
    x.globalAlpha = a;
    x.fillStyle = c;
    x.beginPath();
    x.ellipse(cx * w, cy * h, rx * w, ry * h, rot, 0, TAU);
    x.fill();
  }
  x.restore();
}

let noiseTile: HTMLCanvasElement | null = null;
function grain(x: Ctx, alpha: number) {
  if (!noiseTile) {
    noiseTile = document.createElement("canvas");
    noiseTile.width = noiseTile.height = 256;
    const n = noiseTile.getContext("2d")!;
    const d = n.createImageData(256, 256);
    const rand = seeded(7);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = rand() * 255;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
      d.data[i + 3] = 255;
    }
    n.putImageData(d, 0, 0);
  }
  x.save();
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalAlpha = alpha;
  x.globalCompositeOperation = "overlay";
  x.fillStyle = x.createPattern(noiseTile, "repeat")!;
  x.fillRect(0, 0, x.canvas.width, x.canvas.height);
  x.restore();
}

type Sized = number | ((w: number, h: number) => number);
const sized = (v: Sized, w: number, h: number) => (typeof v === "function" ? v(w, h) : v);

type FlatOpts = { base: Fill; grain?: number };
type AuroraOpts = { base: Fill; bands: Blob[]; blur: number; grain?: number };
type HalftoneOpts = { base: Fill; dot: string; step: Sized; field: (u: number, v: number) => number; light?: Blob[]; grain?: number };
type FlutedOpts = { base: Fill; n: Sized; squeeze: number; blur: number; blobs: Blob[]; shift?: number; grain?: number };
type ArcOpts = {
  base: Fill; top: number; r: number; tilt: number; gap: number; lw: number;
  line: string; glow: string; inner: string; blur: number; grain?: number;
};

function flat(x: Ctx, w: number, h: number, o: FlatOpts) {
  o.base(x, w, h);
  grain(x, o.grain ?? 0.2);
}

function aurora(x: Ctx, w: number, h: number, o: AuroraOpts, dpr: number) {
  o.base(x, w, h);
  blobs(x, w, h, o.bands, w * o.blur, dpr);
  grain(x, o.grain ?? 0.28);
}

// Dot area follows a smooth field on a 45 degree screen, like print halftone.
function halftone(x: Ctx, w: number, h: number, o: HalftoneOpts, dpr: number) {
  o.base(x, w, h);
  const s = sized(o.step, w, h);
  const c = Math.SQRT1_2;
  x.fillStyle = o.dot;
  for (let i = -2; i < ((w + h) * c) / s + 2; i++) {
    for (let j = (-w * c) / s - 2; j < (h * c) / s + 2; j++) {
      const u = i * s;
      const v = j * s;
      const px = (u - v) * c;
      const py = (u + v) * c;
      if (px < -s || px > w + s || py < -s || py > h + s) continue;
      const val = o.field(px / w, py / h);
      if (val <= 0.02) continue;
      x.beginPath();
      x.arc(px, py, s * 0.66 * Math.sqrt(Math.min(1, val)), 0, TAU);
      x.fill();
    }
  }
  if (o.light) blobs(x, w, h, o.light, w * 0.12, dpr);
  grain(x, o.grain ?? 0.3);
}

// Each flute squeezes a wider slice of the scene behind it, which is what reeded glass does.
function fluted(x: Ctx, w: number, h: number, o: FlutedOpts, dpr: number) {
  const src = surface(w, h, dpr);
  o.base(src, w, h);
  blobs(src, w, h, o.blobs, w * o.blur, dpr);
  const n = sized(o.n, w, h);
  const F = w / n;
  const span = F * o.squeeze;
  for (let i = 0; i < n; i++) {
    const dx = i * F;
    const sx = Math.min(Math.max(0, dx + F / 2 - span / 2 + (o.shift ?? 0) * F), w - span);
    x.drawImage(src.canvas, sx * dpr, 0, span * dpr, h * dpr, dx, 0, F + 0.6, h);
    const g = x.createLinearGradient(dx, 0, dx + F, 0);
    g.addColorStop(0, "rgb(255 255 255 / 0.16)");
    g.addColorStop(0.12, "rgb(255 255 255 / 0.04)");
    g.addColorStop(0.6, "rgb(0 0 0 / 0)");
    g.addColorStop(1, "rgb(0 0 0 / 0.26)");
    x.fillStyle = g;
    x.fillRect(dx, 0, F + 0.6, h);
  }
  grain(x, o.grain ?? 0.22);
}

// A lit horizon: one bright rim on black with a faint second ring.
function arc(x: Ctx, w: number, h: number, o: ArcOpts, dpr: number) {
  o.base(x, w, h);
  const R = w * o.r;
  blobs(x, w, h, [[0.5, o.top, 0.7, 0.1, o.tilt, o.glow, 0.28]], w * 0.12, dpr);
  x.save();
  x.translate(w / 2, o.top * h);
  x.rotate(o.tilt);
  x.save();
  x.beginPath();
  x.ellipse(0, R, R, R, 0, 0, TAU);
  x.clip();
  const g = x.createLinearGradient(0, 0, 0, h * 0.7);
  g.addColorStop(0, o.inner);
  g.addColorStop(1, "rgb(0 0 0 / 0)");
  x.fillStyle = g;
  x.fillRect(-R, 0, 2 * R, h);
  x.restore();
  x.strokeStyle = o.line;
  x.lineWidth = o.lw;
  x.shadowColor = o.glow;
  x.shadowBlur = o.blur * dpr;
  x.beginPath();
  x.ellipse(0, R, R, R, 0, 0, TAU);
  x.stroke();
  x.stroke();
  x.shadowBlur = 0;
  x.globalAlpha = 0.4;
  x.lineWidth = 0.8;
  x.beginPath();
  x.ellipse(0, R + o.gap * h, R * 0.97, R, 0, 0, TAU);
  x.stroke();
  x.restore();
  grain(x, o.grain ?? 0.4);
}

const FIRE = linear(0, 0, 0.3, 1, [[0, "#ffc55e"], [0.4, "#eb6b1f"], [0.8, "#8a230f"], [1, "#2a0805"]]);
const PRISM = linear(0, 0, 1, 1, [[0, "#128fb4"], [0.34, "#4f43e0"], [0.66, "#b8389f"], [1, "#ea9a2f"]]);
const RARE = linear(0, 0, 1, 1, [[0, "#2f6bff"], [1, "#0d2bd8"]]);

type Painter = (x: Ctx, w: number, h: number, dpr: number) => void;

// Dot pitch shrinks on small faces so an emblem still shows a pattern, not a few blobs.
const LOOKS: Record<AchievementLook, Painter> = {
  locked: (x, w, h) => flat(x, w, h, { base: linear(0, 0, 0.4, 1, [[0, "#232323"], [1, "#161616"]]), grain: 0.25 }),
  // Starter: unglazed stone with one soft warm band, the plainest print on the page.
  starter: (x, w, h, d) =>
    aurora(x, w, h, {
      base: linear(0, 0, 0.3, 1, [[0, "#3a352e"], [1, "#24211c"]]),
      bands: [[0.45, 0.5, 0.9, 0.14, -0.4, "#cdbfa6", 0.5], [0.3, 0.2, 0.5, 0.2, 0, "#24211c", 0.7]],
      blur: 0.14,
      grain: 0.34,
    }, d),
  uncommon: (x, w, h, d) =>
    aurora(x, w, h, {
      base: linear(0, 0, 0, 1, [[0, "#0c1a10"], [0.55, "#2f5d2a"], [1, "#0e2414"]]),
      bands: [[0.5, 0.55, 0.9, 0.16, -0.4, "#9be564", 0.9], [0.3, 0.25, 0.5, 0.2, 0, "#0c1a10", 0.8]],
      blur: 0.12,
      grain: 0.4,
    }, d),
  rare: (x, w, h, d) =>
    halftone(x, w, h, {
      base: RARE,
      dot: "#030a3d",
      step: (sw) => Math.max(4, Math.min(7.5, sw / 26)),
      field: (u, v) => 0.04 + 0.8 * smooth(0.28, 1, u) * (0.55 + 0.45 * Math.sin(v * 3.4 + u * 4.6)),
      light: [[0.18, 0.2, 0.3, 0.6, 0, "rgb(120 170 255 / 0.35)"]],
    }, d),
  rareSmall: (x, w, h, d) =>
    halftone(x, w, h, { base: RARE, dot: "#030a3d", step: 4, field: (_u, v) => 0.08 + 0.7 * smooth(0.1, 1, v) }, d),
  epic: (x, w, h, d) =>
    aurora(x, w, h, {
      base: linear(0, 0, 0, 1, [[0, "#2b0f6b"], [0.5, "#12072c"], [1, "#1c0b45"]]),
      bands: [
        [0.3, 0.18, 0.8, 0.07, -0.5, "#de8cff", 0.95],
        [0.62, 0.44, 0.9, 0.06, -0.5, "#8d44e6"],
        [0.4, 0.64, 0.7, 0.05, -0.5, "#e05bb5", 0.75],
        [0.2, 0.92, 0.6, 0.08, -0.5, "#5b2bd0", 0.6],
      ],
      blur: 0.09,
    }, d),
  legendary: (x, w, h, d) =>
    arc(x, w, h, {
      base: radial(0.5, 1.1, 1, [[0, "#2a0d05"], [1, "#070302"]]),
      top: 0.52, r: 1.6, tilt: -0.14, gap: 0.05, lw: 2,
      line: "#ffd38a", glow: "#eb6b1f", inner: "rgb(235 107 31 / 0.34)", blur: 24,
    }, d),
  legendaryFlutes: (x, w, h, d) =>
    fluted(x, w, h, {
      base: FIRE, n: 4, squeeze: 2.2, blur: 0.15,
      blobs: [[0.75, 0.5, 0.25, 0.3, 0, "#1a0503", 0.8], [0.25, 0.2, 0.3, 0.2, 0, "#ffd38a", 0.6]],
    }, d),
  mythic: (x, w, h, d) =>
    arc(x, w, h, {
      base: radial(0.5, 1.1, 1, [[0, "#2a1803"], [1, "#070502"]]),
      top: 0.48, r: 1.4, tilt: -0.14, gap: 0.08, lw: 1.6,
      line: "#fff29a", glow: "#f0b21c", inner: "rgb(240 178 28 / 0.3)", blur: 10,
    }, d),
  // Molten: lava seen through reeded glass, darker and redder than the legendary horizon.
  molten: (x, w, h, d) =>
    fluted(x, w, h, {
      base: linear(0, 0, 0.25, 1, [[0, "#ff8a74"], [0.35, "#d8273f"], [0.75, "#5a0a1c"], [1, "#1c0309"]]),
      n: 4, squeeze: 2.4, blur: 0.13,
      blobs: [
        [0.7, 0.62, 0.3, 0.26, 0, "#120206", 0.85],
        [0.28, 0.16, 0.3, 0.18, 0, "#ffc0a8", 0.7],
        [0.2, 0.8, 0.3, 0.1, 0, "#ff5a3c", 0.6],
      ],
    }, d),
  // Shadow: the one light-on-dark halftone, pink dots surfacing out of violet black.
  shadow: (x, w, h, d) =>
    halftone(x, w, h, {
      base: radial(0.8, 0.15, 1.1, [[0, "#3a1170"], [0.5, "#12072c"], [1, "#07030f"]]),
      dot: "#ff6ad6",
      step: (sw) => Math.max(4, Math.min(7, sw / 28)),
      field: (u, v) => 0.7 * smooth(0.25, 1, 1 - v + u * 0.35) * (0.6 + 0.4 * Math.sin(u * 5.2 - v * 2.4)),
      light: [[0.82, 0.12, 0.35, 0.3, 0, "rgb(222 140 255 / 0.25)"]],
      grain: 0.34,
    }, d),
  prism: (x, w, h, d) =>
    fluted(x, w, h, {
      base: PRISM, n: 6, squeeze: 2.3, blur: 0.12,
      blobs: [
        [0.2, 0.12, 0.38, 0.18, 0, "#9ff3ff", 0.85],
        [0.62, 0.36, 0.3, 0.2, 0, "#6a4cf0", 0.8],
        [0.86, 0.55, 0.22, 0.3, 0, "#0d0726", 0.85],
        [0.3, 0.86, 0.42, 0.16, 0, "#ffb35c", 0.75],
      ],
    }, d),
};

// The achievements page paints dozens of faces in a handful of looks and sizes; each bitmap is drawn once.
const cache = new Map<string, HTMLCanvasElement>();
const CACHE_MAX = 96;

/** Paints `look` at w x h CSS pixels into `target`, sizing its backing store for the screen. */
export function paintAchievementTexture(target: HTMLCanvasElement, look: AchievementLook, w: number, h: number) {
  if (w < 1 || h < 1) return;
  const dpr = window.devicePixelRatio || 1;
  const key = `${look}:${Math.round(w)}x${Math.round(h)}@${dpr}`;
  let bitmap = cache.get(key);
  if (!bitmap) {
    const x = surface(w, h, dpr);
    LOOKS[look](x, w, h, dpr);
    bitmap = x.canvas;
    lruSet(cache, key, bitmap, CACHE_MAX);
  }
  target.width = bitmap.width;
  target.height = bitmap.height;
  target.getContext("2d")?.drawImage(bitmap, 0, 0);
}
