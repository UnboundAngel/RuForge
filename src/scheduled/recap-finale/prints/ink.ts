export const INK = "#17120f";
export const PAPER = "#EFE6D2";
export const RED = "#D93A21";

type Rgb = [number, number, number];
const INK_RGB: Rgb = [23, 18, 15];
const PAPER_RGB: Rgb = [239, 230, 210];
const RED_RGB: Rgb = [217, 58, 33];

/** Evened brightness per pixel, 0 to 1. */
export type Plate = { size: number; tone: Float32Array };
/** `solid` is three flat tones; `dots` the same as halftone; `smooth` is `paper` without its margin. */
export type Look = "paper" | "red" | "solid" | "dots" | "smooth";

const MARGIN: Record<Look, number> = { paper: 8 / 240, red: 0, solid: 21 / 640, dots: 30 / 1440, smooth: 0 };

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const edge = (at: number, soft: number, v: number) => clamp((v - at) / soft + 0.5);

/** Fixed noise, so a print comes out the same every time. */
function noise(i: number): number {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x) - 0.5;
}

/**
 * Half stretched, half equalised: murky and washed-out covers end up printing alike. No brightness
 * may claim more than 1/64 of the range, or a nearly black cover prints its JPEG noise as blocks.
 */
export function toPlate(px: Uint8ClampedArray, size: number): Plate {
  const count = size * size;
  const luma = new Uint8Array(count);
  const hist = new Uint32Array(256);
  for (let i = 0; i < count; i++) {
    const v = Math.round(px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114);
    luma[i] = v;
    hist[v]++;
  }
  const cap = count / 64;
  const spare = hist.reduce((sum, n) => sum + Math.max(0, n - cap), 0) / 256;
  const rank = new Float32Array(256);
  let low = 0;
  let high = 0;
  for (let v = 0, below = 0, ranked = 0; v < 256; v++) {
    const share = Math.min(hist[v], cap) + spare;
    rank[v] = (ranked + share / 2) / count;
    ranked += share;
    below += hist[v];
    if (below < count * 0.02) low = v;
    if (below < count * 0.98) high = v;
  }
  const curve = rank.map((r, v) => 0.55 * clamp((v - low) / Math.max(64, high - low)) + 0.45 * r);
  return { size, tone: Float32Array.from(luma, (v) => curve[v]) };
}

function blend(out: Rgb, to: Rgb, t: number) {
  for (let c = 0; c < 3; c++) out[c] += (to[c] - out[c]) * t;
}

/** Halftone coverage of one pixel on a screen turned by `angle`. */
function dot(x: number, y: number, cell: number, angle: number, amount: number): number {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = (Math.PI * 2) / cell;
  return edge(1 - amount, 0.16, (Math.cos((x * c + y * s) * k) + Math.cos((y * c - x * s) * k)) / 4 + 0.5);
}

const SLICE_MS = 8;

/** Prints in short slices with a `pause` between them, so the app never drops a frame for it. */
export async function print({ size, tone }: Plate, look: Look, pause: () => Promise<void>): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const margin = Math.round(size * MARGIN[look]);
  const cell = size / 96;
  // The red plate lands a little off the black one, like a hand-fed press.
  const slip = Math.round(size / 360);
  const rgb: Rgb = [0, 0, 0];

  let since = performance.now();
  for (let i = 0; i < tone.length; i++) {
    const x = i % size;
    if (x === 0 && performance.now() - since > SLICE_MS) {
      await pause();
      since = performance.now();
    }
    const y = (i - x) / size;
    const t = tone[i];
    rgb[0] = rgb[1] = rgb[2] = 0;
    if (x < margin || y < margin || x >= size - margin || y >= size - margin) {
      blend(rgb, PAPER_RGB, 1);
    } else if (look === "dots") {
      const under = tone[Math.max(0, y - slip) * size + Math.max(0, x - slip)];
      blend(rgb, PAPER_RGB, 1);
      blend(rgb, RED_RGB, dot(x - slip, y - slip, cell, 0.785, clamp((1 - under) * 1.9 - 0.12)));
      blend(rgb, INK_RGB, dot(x, y, cell, 0.262, clamp((1 - t) * 2.1 - 0.95)));
    } else {
      blend(rgb, INK_RGB, 1);
      if (look === "red") {
        blend(rgb, RED_RGB, edge(0.46, 0.62, t + noise(i) * 0.08));
      } else if (look === "solid") {
        const v = t + noise(i) * 0.05;
        blend(rgb, RED_RGB, edge(0.36, 0.02, v));
        blend(rgb, PAPER_RGB, edge(0.66, 0.02, v));
      } else {
        blend(rgb, PAPER_RGB, clamp(t * t * (3 - 2 * t) + noise(i) * 0.07));
      }
    }
    img.data.set(rgb, i * 4);
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
