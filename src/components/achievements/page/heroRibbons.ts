/** The silver light ribbons behind the Achievements hero, the same motif as the Christmas promo. */

type Pt = [number, number];
type Ribbon = { p: [Pt, Pt, Pt, Pt]; width: number; alpha: number; fibres: number; spread: number; twist: number };

// Points are fractions of the hero box; widths and spreads are fractions of its width.
const RIBBONS: Ribbon[] = [
  { p: [[0.34, -0.15], [0.5, 0.3], [0.56, 0.62], [0.7, 1.15]], width: 0.06, alpha: 0.2, fibres: 26, spread: 0.06, twist: 1.6 },
  { p: [[0.6, -0.1], [0.74, 0.22], [0.88, 0.12], [1.12, 0.36]], width: 0.045, alpha: 0.15, fibres: 20, spread: 0.045, twist: -1.2 },
  { p: [[-0.1, 1.02], [0.3, 0.74], [0.68, 1.06], [1.12, 0.8]], width: 0.05, alpha: 0.16, fibres: 22, spread: 0.05, twist: 1.1 },
  { p: [[0.82, -0.1], [0.92, 0.3], [1.02, 0.42], [1.1, 0.7]], width: 0.03, alpha: 0.1, fibres: 12, spread: 0.03, twist: -0.8 },
];

function seeded(start: number) {
  let seed = start;
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function curve(x: CanvasRenderingContext2D, [a, b, c, d]: Pt[]) {
  x.beginPath();
  x.moveTo(a[0], a[1]);
  x.bezierCurveTo(b[0], b[1], c[0], c[1], d[0], d[1]);
}

/** Paints the ribbons at w x h CSS pixels. Same seed every time, so a resize redraws the same picture. */
export function paintHeroRibbons(c: HTMLCanvasElement, w: number, h: number) {
  if (w < 1 || h < 1) return;
  const dpr = window.devicePixelRatio || 1;
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  const x = c.getContext("2d");
  if (!x) return;
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.clearRect(0, 0, w, h);
  x.lineCap = "round";
  const rand = seeded(23);

  for (const r of RIBBONS) {
    const pts = r.p.map(([u, v]) => [u * w, v * h] as Pt);
    const [a, , , d] = pts;
    const len = Math.hypot(d[0] - a[0], d[1] - a[1]) || 1;
    const nx = -(d[1] - a[1]) / len;
    const ny = (d[0] - a[0]) / len;

    x.save();
    x.filter = `blur(${r.width * w * 0.4}px)`;
    x.strokeStyle = `rgb(255 255 255 / ${r.alpha})`;
    x.lineWidth = r.width * w;
    curve(x, pts);
    x.stroke();
    x.restore();

    // Fibres cross over each other along the band, which is what makes it read as silk rather than a blur.
    for (let i = 0; i < r.fibres; i++) {
      const t = i / (r.fibres - 1) - 0.5;
      const off = t * r.spread * w;
      const k = [1, 1 + r.twist * Math.sin(i * 0.7), 1 - r.twist * Math.cos(i * 0.5), 1];
      const shifted = pts.map(([px, py], j) => [px + nx * off * k[j], py + ny * off * k[j]] as Pt);
      x.strokeStyle = `rgb(255 255 255 / ${(0.025 + rand() * 0.07) * (1 - Math.abs(t))})`;
      x.lineWidth = 0.5 + rand() * 0.9;
      curve(x, shifted);
      x.stroke();
    }
  }

  for (let i = 0; i < 90; i++) {
    x.fillStyle = `rgb(255 255 255 / ${0.12 + rand() * 0.45})`;
    x.beginPath();
    x.arc(rand() * w, rand() * h, 0.35 + rand() * 0.8, 0, Math.PI * 2);
    x.fill();
  }
}
