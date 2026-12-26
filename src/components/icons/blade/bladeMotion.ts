import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";

/** Geometry and springs for icons that redraw themselves. Every frame is drawn from spring values alone,
 *  so a click halfway through only moves the targets and the shape carries on from where it is. */

export type Pt = [x: number, y: number, radius?: number];

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
export const inOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
export const outC = (t: number) => 1 - (1 - t) ** 3;
export const fix = (v: number) => v.toFixed(3);
export const line = (pts: Pt[]) =>
  pts.length ? `M${pts.map(([x, y]) => `${fix(x)} ${fix(y)}`).join("L")}Z` : "";

/** Corner points with rounding radii, flattened so shapes can be cut and bent. */
export function round(pts: Pt[]): Pt[] {
  return pts.flatMap(([x, y, r = 0], i): Pt[] => {
    if (!r) return [[x, y]];
    const toward = ([tx, ty]: Pt) => {
      const len = Math.hypot(tx - x, ty - y);
      const k = len ? Math.min(r, len / 2) / len : 0;
      return [x + (tx - x) * k, y + (ty - y) * k];
    };
    const a = toward(pts[(i + pts.length - 1) % pts.length]);
    const b = toward(pts[(i + 1) % pts.length]);
    return Array.from({ length: 7 }, (_, j): Pt => {
      const t = j / 6;
      const u = 1 - t;
      return [
        u * u * a[0] + 2 * u * t * x + t * t * b[0],
        u * u * a[1] + 2 * u * t * y + t * t * b[1],
      ];
    });
  });
}

/** Keeps the part of an outline above `y`. */
export function cutBelow(pts: Pt[], y: number): Pt[] {
  const out: Pt[] = [];
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const aIn = a[1] <= y;
    if (aIn) out.push(a);
    if (aIn !== b[1] <= y) out.push([a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]), y]);
  });
  return out;
}

export const blend = (a: Pt[], b: Pt[], t: number): Pt[] =>
  a.map(([x, y, r = 0], i) => {
    const [u, v, s = 0] = b[i];
    return [mix(x, u, t), mix(y, v, t), Math.max(0, mix(r, s, t))];
  });

export const shift = (pts: Pt[], dx: number, dy: number): Pt[] => pts.map(([x, y, r]) => [x + dx, y + dy, r]);

/** Solids all wind one way and holes the other, so solids may overlap without knocking each other out. */
export function plate(solids: Pt[][], holes: Pt[][] = []): string {
  const wind = (pts: Pt[], way: number) => {
    const area = pts.reduce((sum, [x, y], i) => {
      const [u, v] = pts[(i + 1) % pts.length];
      return sum + x * v - u * y;
    }, 0);
    return line(area * way < 0 ? [...pts].reverse() : pts);
  };
  return [...solids.map((p) => wind(p, 1)), ...holes.map((p) => wind(p, -1))].join("");
}

/** `w`: how quick. `z`: 1 stops dead, less than 1 lands with a small rebound. */
export type SpringTuning = readonly [w: number, z: number];
type Spring = { x: number; v: number };

export function step(s: Spring, to: number, [w, z]: SpringTuning, dt: number): boolean {
  const n = Math.ceil(dt / 0.004);
  for (let i = 0; i < n; i++) {
    s.v += (w * w * (to - s.x) - 2 * z * w * s.v) * (dt / n);
    s.x += s.v * (dt / n);
  }
  const still = Math.abs(to - s.x) < 0.001 && Math.abs(s.v) < 0.02;
  if (still) {
    s.x = to;
    s.v = 0;
  }
  return still;
}

/** Paints once on mount at the targets, then only while a target change is still settling.
 *  Pass a constant `tuning`. `paint` writes to the DOM through refs, so frames never render React.
 *  Returns `kick(index, velocity)` for a push that leaves the target where it is. */
export function useBladeSprings(
  targets: readonly number[],
  tuning: readonly SpringTuning[],
  paint: (x: number[], v: number[]) => void,
) {
  const reduceMotion = useReducedMotion();
  const springs = useRef<Spring[] | null>(null);
  const latest = useRef({ targets, tuning, paint, reduceMotion });
  const frame = useRef(0);

  const wake = useCallback(() => {
    const draw = (all: Spring[]) => latest.current.paint(all.map((s) => s.x), all.map((s) => s.v));
    const first = !springs.current;
    const all = (springs.current ??= latest.current.targets.map((x) => ({ x, v: 0 })));
    if (first || latest.current.reduceMotion) {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      all.forEach((s, i) => Object.assign(s, { x: latest.current.targets[i], v: 0 }));
      draw(all);
      return;
    }
    if (frame.current) return;
    let then = performance.now();
    const turn = (now: number) => {
      const dt = clamp((now - then) / 1000, 0, 0.05);
      then = now;
      const { targets: to, tuning: tune } = latest.current;
      const still = all.map((s, i) => step(s, to[i], tune[i], dt)).every(Boolean);
      draw(all);
      frame.current = still ? 0 : requestAnimationFrame(turn);
    };
    frame.current = requestAnimationFrame(turn);
  }, []);

  useLayoutEffect(() => {
    latest.current = { targets, tuning, paint, reduceMotion };
  });
  const key = targets.join();
  useLayoutEffect(wake, [key, reduceMotion, wake]);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      springs.current = null;
    },
    [],
  );

  return useCallback(
    (index: number, velocity: number) => {
      const s = springs.current?.[index];
      if (!s || latest.current.reduceMotion) return;
      s.v = velocity;
      wake();
    },
    [wake],
  );
}
