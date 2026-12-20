import { useEffect, useRef, useState } from "react";
import { artUrl } from "./LazyThumb";
import type { CompanionItem } from "../types";
import "./blurbackdrop.css";

// A CSS blur of 20+ px on a full-bleed layer is re-run by the GPU whenever the layer repaints, which iOS pays for
// during parallax and page pushes. The cover only needs to be soft, so it is shrunk, blurred and graded once on a
// tiny canvas and the browser stretches that with plain texture sampling.
const SIZE = 48;
const RADIUS = 4;
const PASSES = 3;

type Grade = { saturate: number; brightness: number };

const pixels = new Map<string, Uint8ClampedArray>();

function boxBlur(src: Uint8ClampedArray, horizontal: boolean): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const span = RADIUS * 2 + 1;
  for (let line = 0; line < SIZE; line++) {
    for (let ch = 0; ch < 3; ch++) {
      const at = (i: number) => {
        const k = Math.min(SIZE - 1, Math.max(0, i));
        return (horizontal ? line * SIZE + k : k * SIZE + line) * 4 + ch;
      };
      let sum = 0;
      for (let i = -RADIUS; i <= RADIUS; i++) sum += src[at(i)]!;
      for (let i = 0; i < SIZE; i++) {
        out[at(i)] = sum / span;
        sum += src[at(i + RADIUS + 1)]! - src[at(i - RADIUS)]!;
      }
    }
  }
  for (let i = 3; i < out.length; i += 4) out[i] = 255;
  return out;
}

function grade(data: Uint8ClampedArray, { saturate, brightness }: Grade) {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    data[i] = (lum + (r - lum) * saturate) * brightness;
    data[i + 1] = (lum + (g - lum) * saturate) * brightness;
    data[i + 2] = (lum + (b - lum) * saturate) * brightness;
  }
}

function render(img: HTMLImageElement, g: Grade): Uint8ClampedArray | null {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, SIZE, SIZE);
  let data = ctx.getImageData(0, 0, SIZE, SIZE).data;
  for (let p = 0; p < PASSES; p++) data = boxBlur(boxBlur(data, true), false);
  grade(data, g);
  return data;
}

function load(url: string, g: Grade): Promise<Uint8ClampedArray | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(render(img, g));
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

type Props = {
  item: CompanionItem | null;
  /** Positions the backdrop; the tint behind it shows until the cover is ready. */
  className: string;
  saturate: number;
  brightness: number;
};

/** The cover as a soft, graded wash. Looks like `filter: blur()` without paying for it on every repaint. */
export function BlurBackdrop({ item, className, saturate, brightness }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const id = item?.hasThumb ? item.id : null;
  const v = item?.thumbV;

  useEffect(() => {
    setReady(false);
    if (!id) return;
    const g = { saturate, brightness };
    const key = `${id}:${v ?? 0}:${saturate}:${brightness}`;
    let cancelled = false;
    const paint = (data: Uint8ClampedArray | null) => {
      const ctx = canvas.current?.getContext("2d");
      if (cancelled || !data || !ctx) return;
      ctx.putImageData(new ImageData(new Uint8ClampedArray(data), SIZE, SIZE), 0, 0);
      setReady(true);
    };
    const hit = pixels.get(key);
    if (hit) {
      paint(hit);
      return;
    }
    void load(artUrl(id, v), g).then((data) => {
      if (data) pixels.set(key, data);
      paint(data);
    });
    return () => { cancelled = true; };
  }, [id, v, saturate, brightness]);

  return (
    <div className={className} aria-hidden>
      <canvas ref={canvas} width={SIZE} height={SIZE} className={`ph-blurback${ready ? " is-ready" : ""}`} />
    </div>
  );
}
