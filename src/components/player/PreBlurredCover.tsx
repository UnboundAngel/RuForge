import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** Draw at 1/8 size: a 64px Gaussian has no detail a bilinear upscale of 1/8 can lose. */
const SCALE = 8;

function gaussianKernel(sigma: number): Float32Array {
  const radius = Math.ceil(sigma * 3);
  const k = new Float32Array(radius * 2 + 1);
  let sum = 0;
  for (let i = -radius; i <= radius; i++) sum += k[i + radius] = Math.exp(-(i * i) / (2 * sigma * sigma));
  return k.map((v) => v / sum);
}

/** One separable pass over RGBA floats; pixels past the edge count as transparent, like CSS blur(). */
function blurPass(src: Float32Array, w: number, h: number, k: Float32Array, horizontal: boolean): Float32Array {
  const out = new Float32Array(src.length);
  const radius = (k.length - 1) / 2;
  const [len, lines] = horizontal ? [w, h] : [h, w];
  for (let line = 0; line < lines; line++) {
    for (let p = 0; p < len; p++) {
      const o = 4 * (horizontal ? line * w + p : p * w + line);
      for (let t = Math.max(0, p - radius); t <= Math.min(len - 1, p + radius); t++) {
        const i = 4 * (horizontal ? line * w + t : t * w + line);
        const kv = k[t - p + radius];
        out[o] += src[i] * kv;
        out[o + 1] += src[i + 1] * kv;
        out[o + 2] += src[i + 2] * kv;
        out[o + 3] += src[i + 3] * kv;
      }
    }
  }
  return out;
}

/** CSS `blur(sigma) saturate(s)`: blur premultiplied, then the spec's saturate matrix on straight color. */
function blurSaturate(img: ImageData, sigma: number, s: number) {
  const { data, width: w, height: h } = img;
  const pre = new Float32Array(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255;
    pre[i] = data[i] * a;
    pre[i + 1] = data[i + 1] * a;
    pre[i + 2] = data[i + 2] * a;
    pre[i + 3] = data[i + 3];
  }
  const k = gaussianKernel(sigma);
  const b = blurPass(blurPass(pre, w, h, k, true), w, h, k, false);
  for (let i = 0; i < data.length; i += 4) {
    const a = b[i + 3];
    const u = a > 0 ? 255 / a : 0;
    const [r, g, bl] = [b[i] * u, b[i + 1] * u, b[i + 2] * u];
    data[i] = (0.213 + 0.787 * s) * r + (0.715 - 0.715 * s) * g + (0.072 - 0.072 * s) * bl;
    data[i + 1] = (0.213 - 0.213 * s) * r + (0.715 + 0.285 * s) * g + (0.072 - 0.072 * s) * bl;
    data[i + 2] = (0.213 - 0.213 * s) * r + (0.715 - 0.715 * s) * g + (0.072 + 0.928 * s) * bl;
    data[i + 3] = a;
  }
}

/** The last blurred bitmap: the stage remounts on every expand, and the cover rarely changes in between. */
let last: { key: string; pixels: ImageData } | null = null;

const cacheKey = (canvas: HTMLCanvasElement, src: string, blurPx: number, saturate: number) =>
  `${src}|${Math.round(canvas.offsetWidth / SCALE)}x${Math.round(canvas.offsetHeight / SCALE)}|${blurPx}|${saturate}`;

function blitCached(canvas: HTMLCanvasElement, key: string) {
  const ctx = canvas.getContext("2d");
  if (!ctx || last?.key !== key) return false;
  canvas.width = last.pixels.width;
  canvas.height = last.pixels.height;
  ctx.putImageData(last.pixels, 0, 0);
  return true;
}

function paint(canvas: HTMLCanvasElement, img: HTMLImageElement, key: string, blurPx: number, saturate: number) {
  const w = Math.max(1, Math.round(canvas.offsetWidth / SCALE));
  const h = Math.max(1, Math.round(canvas.offsetHeight / SCALE));
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const fit = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * fit;
  const dh = img.naturalHeight * fit;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  const pixels = ctx.getImageData(0, 0, w, h);
  blurSaturate(pixels, blurPx / SCALE, saturate);
  ctx.putImageData(pixels, 0, 0);
  last = { key, pixels };
  return true;
}

/**
 * A cover with `object-cover` + `blur()` + `saturate()`, blurred once into a canvas. WebKitGTK paints
 * without compositing, so a CSS blur re-runs on every frame anything above it fades; this one is a
 * plain bitmap. Shows `fallback` (the CSS version) until the canvas is drawn or if the cover can't be read.
 */
export function PreBlurredCover({
  src,
  className,
  blurPx,
  saturate,
  fallback,
}: {
  src: string;
  className: string;
  blurPx: number;
  saturate: number;
  fallback: ReactNode;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState<string | null>(null);

  // Layout effect: a cached bitmap lands before the first paint, so the CSS fallback never shows.
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (blitCached(canvas, cacheKey(canvas, src, blurPx, saturate))) setDrawn(src);
    let loaded: HTMLImageElement | null = null;
    let frame = 0;
    const redraw = () => {
      frame = 0;
      const key = cacheKey(canvas, src, blurPx, saturate);
      try {
        if (blitCached(canvas, key) || (loaded && paint(canvas, loaded, key, blurPx, saturate))) setDrawn(src);
      } catch {
        // Unreadable cover (no CORS): the CSS fallback stays.
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(redraw);
    };
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      loaded = img;
      schedule();
    };
    img.src = src;
    const ro = new ResizeObserver(schedule);
    ro.observe(canvas);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame);
      img.onload = null;
    };
  }, [src, blurPx, saturate]);

  const ready = drawn === src;
  return (
    <>
      {!ready && fallback}
      <canvas ref={ref} className={className} style={{ visibility: ready ? "visible" : "hidden" }} aria-hidden />
    </>
  );
}
