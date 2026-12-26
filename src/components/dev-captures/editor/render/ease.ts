type Timing = { duration: number; ease?: readonly [number, number, number, number] };

/** y at x on the CSS cubic-bezier through (x1, y1), (x2, y2); x(t) is monotonic, so bisection finds t. */
function bezier([x1, y1, x2, y2]: readonly number[], x: number): number {
  const at = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  let lo = 0, hi = 1, t = x;
  for (let i = 0; i < 20; i++) {
    if (at(x1, x2, t) < x) lo = t;
    else hi = t;
    t = (lo + hi) / 2;
  }
  return at(y1, y2, t);
}

/** Eased 0..1 progress `ms` into a motion transition from `overlayMotion.ts`, for canvas animation. */
export function progress(timing: Timing, ms: number): number {
  const x = timing.duration > 0 ? Math.min(1, Math.max(0, ms / (timing.duration * 1000))) : 1;
  return x === 0 || x === 1 || !timing.ease ? x : bezier(timing.ease, x);
}
