import type { Pts, Stroke } from "./types";

export function pack(stroke: Stroke): Pts {
  const out = new Float64Array(stroke.length * 2);
  for (let i = 0; i < stroke.length; i++) {
    out[i * 2] = stroke[i][0];
    out[i * 2 + 1] = stroke[i][1];
  }
  return out;
}

export const count = (p: Pts) => p.length >> 1;

export function dist(p: Pts, i: number, j: number) {
  return Math.hypot(p[j * 2] - p[i * 2], p[j * 2 + 1] - p[i * 2 + 1]);
}

/** Length of points [from, to]; `closed` adds the segment back to `from`. */
export function pathLength(p: Pts, from = 0, to = count(p) - 1, closed = false) {
  let len = closed ? dist(p, to, from) : 0;
  for (let i = from; i < to; i++) len += dist(p, i, i + 1);
  return len;
}

/** n points at equal arc-length spacing over points [0, last]; a closed loop wraps back to point 0. */
export function resample(p: Pts, n: number, last = count(p) - 1, closed = false): Pts {
  const out = new Float64Array(n * 2);
  const total = pathLength(p, 0, last, closed);
  const step = total / (closed ? n : n - 1);
  out[0] = p[0];
  out[1] = p[1];
  let k = 1;
  let acc = 0;
  for (let i = 0; i < last + (closed ? 1 : 0) && k < n; i++) {
    const j = i === last ? 0 : i + 1;
    const ax = p[i * 2], ay = p[i * 2 + 1];
    const seg = Math.hypot(p[j * 2] - ax, p[j * 2 + 1] - ay);
    while (acc + seg >= step * k && k < n && seg > 0) {
      const t = (step * k - acc) / seg;
      out[k * 2] = ax + (p[j * 2] - ax) * t;
      out[k * 2 + 1] = ay + (p[j * 2 + 1] - ay) * t;
      k++;
    }
    acc += seg;
  }
  for (; k < n; k++) {
    out[k * 2] = p[last * 2];
    out[k * 2 + 1] = p[last * 2 + 1];
  }
  return out;
}

export function bboxDiagonal(p: Pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) {
    x0 = Math.min(x0, p[i]);
    x1 = Math.max(x1, p[i]);
    y0 = Math.min(y0, p[i + 1]);
    y1 = Math.max(y1, p[i + 1]);
  }
  return Math.hypot(x1 - x0, y1 - y0);
}

/** Largest distance of points [from, to] from the chord between them. */
export function maxDevFromChord(p: Pts, from: number, to: number) {
  const ax = p[from * 2], ay = p[from * 2 + 1];
  const dx = p[to * 2] - ax, dy = p[to * 2 + 1] - ay;
  const len = Math.hypot(dx, dy) || 1;
  let max = 0;
  for (let i = from + 1; i < to; i++) {
    max = Math.max(max, Math.abs((p[i * 2] - ax) * dy - (p[i * 2 + 1] - ay) * dx) / len);
  }
  return max;
}
