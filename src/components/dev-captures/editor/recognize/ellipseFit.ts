import type { Pts } from "./types";

export type Ellipse = { cx: number; cy: number; a: number; b: number; theta: number };

/**
 * Ellipse with the same area moments as the closed polygon (Green's theorem). For a filled ellipse
 * the covariance eigenvalues are a^2/4 and b^2/4. Null when the loop crosses itself into a degenerate region.
 */
export function ellipseFromAreaMoments(p: Pts): Ellipse | null {
  const n = p.length >> 1;
  const ox = p[0], oy = p[1];
  let A = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const x0 = p[i * 2] - ox, y0 = p[i * 2 + 1] - oy, x1 = p[j * 2] - ox, y1 = p[j * 2 + 1] - oy;
    const c = x0 * y1 - x1 * y0;
    A += c;
    sx += (x0 + x1) * c;
    sy += (y0 + y1) * c;
    sxx += (x0 * x0 + x0 * x1 + x1 * x1) * c;
    syy += (y0 * y0 + y0 * y1 + y1 * y1) * c;
    sxy += (x0 * y1 + 2 * x0 * y0 + 2 * x1 * y1 + x1 * y0) * c;
  }
  A /= 2;
  if (Math.abs(A) < 1e-9) return null;
  const mx = sx / (6 * A), my = sy / (6 * A);
  const vxx = sxx / (12 * A) - mx * mx, vyy = syy / (12 * A) - my * my, vxy = sxy / (24 * A) - mx * my;
  const half = (vxx + vyy) / 2, root = Math.hypot((vxx - vyy) / 2, vxy);
  const l2 = half - root;
  if (l2 <= 0) return null;
  return { cx: mx + ox, cy: my + oy, a: 2 * Math.sqrt(half + root), b: 2 * Math.sqrt(l2), theta: Math.atan2(2 * vxy, vxx - vyy) / 2 };
}

/** Mean |distance from centre - ellipse radius in that direction| over the mean radius. */
export function radialError(p: Pts, e: Ellipse) {
  const cos = Math.cos(e.theta), sin = Math.sin(e.theta);
  let sum = 0;
  for (let i = 0; i < p.length; i += 2) {
    const dx = p[i] - e.cx, dy = p[i + 1] - e.cy;
    const u = dx * cos + dy * sin, v = dy * cos - dx * sin;
    const d = Math.hypot(u, v) || 1;
    sum += Math.abs(d - (e.a * e.b) / Math.hypot((e.b * u) / d, (e.a * v) / d));
  }
  return sum / (p.length >> 1) / ((e.a + e.b) / 2);
}
