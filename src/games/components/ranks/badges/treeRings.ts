import { f, LINE, SW } from "./common";

/** Account Age: a cut log whose rings grow and darken with time. */
const TIERS = [
  { rings: 1, wood: "#f1dcb2", ring: "#d9b47c", heart: null, bark: 3 },
  { rings: 2, wood: "#ecd09e", ring: "#cf9f62", heart: null, bark: 4 },
  { rings: 4, wood: "#e5c189", ring: "#bf8a4c", heart: null, bark: 5 },
  { rings: 7, wood: "#dcb276", ring: "#ad7740", heart: "#c99654", bark: 6 },
  { rings: 10, wood: "#cf9f62", ring: "#97612f", heart: "#b37b3e", bark: 7 },
  { rings: 14, wood: "#bd8a50", ring: "#7c4b23", heart: "#9a6331", bark: 8 },
  { rings: 20, wood: "#a9773f", ring: "#653a1a", heart: "#7f4c22", bark: 9 },
] as const;

/** Seeded so each tier's rings look hand-cut but render the same every time. */
function rnd(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function wobble(r: number, ph: number, amp: number, n = 96): string {
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + amp * (Math.sin(3 * a + ph) * 0.6 + Math.sin(5 * a + ph * 2.1) * 0.4);
    pts.push(`${f(64 + 2 + r * k * Math.cos(a))} ${f(64 + r * k * Math.sin(a))}`);
  }
  return "M" + pts.join("L") + "Z";
}

export function treeRingsBadge(t: number): string {
  const d = TIERS[t];
  const R = 50;
  const rand = rnd(7 + t * 13);
  const jag: string[] = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const r = R + (i % 2 ? 1.5 : 3.5) + rand() * 1.5;
    jag.push(`${f(64 + r * Math.cos(a))} ${f(64 + r * Math.sin(a))}`);
  }
  let s = `<path d="M${jag.join("L")}Z" fill="#4a2f1f" stroke="${LINE}" stroke-width="${SW}" stroke-linejoin="round"/>`;
  const woodR = R - d.bark + 2;
  s += `<path d="${wobble(woodR, 0.4, 0.02)}" fill="#6e4a32"/>`;
  s += `<path d="${wobble(woodR - 2, 0.4, 0.02)}" fill="${d.wood}"/>`;
  // wide early growth, tight late growth
  const radii: number[] = [];
  for (let i = 1; i <= d.rings; i++) {
    const u = i / (d.rings + 0.6);
    radii.push(Math.sqrt(u) * (woodR - 4) * (0.96 + rand() * 0.06));
  }
  if (d.heart) s += `<path d="${wobble(radii[Math.floor(d.rings * 0.45)], 1.3, 0.03)}" fill="${d.heart}"/>`;
  radii.forEach((r, i) => {
    s += `<path d="${wobble(r, 1.3 + i * 0.07, 0.03 + rand() * 0.01)}" fill="none" stroke="${d.ring}" stroke-width="${i % 4 === 3 ? 2 : 1.3}"/>`;
  });
  s += `<circle cx="66" cy="64" r="${t === 0 ? 3 : 2.4}" fill="${d.ring}"/>`;
  if (t >= 5) {
    const cracks = t === 6 ? [[-30, 0.7], [100, 0.45], [205, 0.6]] : [[-30, 0.55]];
    for (const [deg, len] of cracks) {
      const a = (deg * Math.PI) / 180;
      const r0 = woodR - 1;
      const r1 = woodR * (1 - len);
      const x0 = 66 + r0 * Math.cos(a);
      const y0 = 64 + r0 * Math.sin(a);
      const x1 = 66 + r1 * Math.cos(a);
      const y1 = 64 + r1 * Math.sin(a);
      const nx = -Math.sin(a) * 3.2;
      const ny = Math.cos(a) * 3.2;
      s += `<path d="M${f(x0 + nx)} ${f(y0 + ny)}L${f(x1)} ${f(y1)}L${f(x0 - nx)} ${f(y0 - ny)}Z" fill="${LINE}" opacity="0.8"/>`;
    }
  }
  if (t === 6) s += `<path d="M24 34Q30 22 44 17Q36 26 32 38Z" fill="#6f8a3c" stroke="${LINE}" stroke-width="2"/><path d="M100 98Q96 108 84 113Q92 104 94 96Z" fill="#6f8a3c" stroke="${LINE}" stroke-width="2"/>`;
  return s;
}
