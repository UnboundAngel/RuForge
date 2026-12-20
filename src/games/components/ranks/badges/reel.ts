import { f, GOLD, LINE, SW, type Tone } from "./common";

/** Watch Time: a film reel that fills with film, in better metal each tier. */
const TIERS: { film: number; holes: number; m: Tone }[] = [
  { film: 20, holes: 3, m: { l: "#8a8a92", b: "#5e5e66", d: "#3a3a40" } },
  { film: 26, holes: 3, m: { l: "#d8d8d4", b: "#aeaeaa", d: "#7c7c78" } },
  { film: 31, holes: 5, m: { l: "#e3e8ec", b: "#b5bec6", d: "#7b858e" } },
  { film: 35, holes: 5, m: { l: "#a8d0e0", b: "#5d97b0", d: "#2f6176" } },
  { film: 39, holes: 5, m: { l: "#f2cf7a", b: "#c9973c", d: "#87601d" } },
  { film: 43, holes: 6, m: { l: "#f0b89a", b: "#c9764c", d: "#86452a" } },
  { film: 46, holes: 6, m: GOLD },
];

function sector(r0: number, r1: number, a0: number, a1: number): string {
  const p = (r: number, a: number) => `${f(64 + r * Math.cos(a))} ${f(64 + r * Math.sin(a))}`;
  return `M${p(r0, a0)}L${p(r1, a0)}A${r1} ${r1} 0 0 1 ${p(r1, a1)}L${p(r0, a1)}A${r0} ${r0} 0 0 0 ${p(r0, a0)}Z`;
}

export function reelBadge(t: number): string {
  const d = TIERS[t];
  const m = d.m;
  let s = "";
  if (t >= 5) {
    s += `<g transform="rotate(-24 64 64)"><rect x="60" y="${64 + d.film - 6}" width="66" height="13" fill="#8a5a2e" stroke="${LINE}" stroke-width="2.4"/>`;
    for (let x = 70; x < 120; x += 7) s += `<rect x="${x}" y="${64 + d.film - 4}" width="3" height="2.4" fill="#d9c9a8"/><rect x="${x}" y="${64 + d.film + 3.6}" width="3" height="2.4" fill="#d9c9a8"/>`;
    s += `</g>`;
  }
  s += `<circle cx="64" cy="64" r="48" fill="${m.d}" stroke="${LINE}" stroke-width="${SW}"/>`;
  s += `<circle cx="64" cy="64" r="${d.film}" fill="#2b2118"/>`;
  for (let r = 16; r < d.film; r += 3) s += `<circle cx="64" cy="64" r="${r}" fill="none" stroke="#4a3a2b" stroke-width="0.8"/>`;
  const holes: string[] = [];
  for (let i = 0; i < d.holes; i++) {
    const a0 = -Math.PI / 2 + (i * 2 * Math.PI) / d.holes + 0.22;
    const a1 = a0 + (2 * Math.PI) / d.holes - 0.44;
    holes.push(sector(16, 40, a0, a1));
  }
  const disc = `M64 18a46 46 0 1 1 0 92a46 46 0 1 1 0-92Z`;
  s += `<path d="${disc}${holes.join("")}" fill="${m.b}" fill-rule="evenodd"/>`;
  s += `<path d="M64 18a46 46 0 0 1 40 23" fill="none" stroke="${m.l}" stroke-width="3" stroke-linecap="round"/>`;
  s += holes.map((h) => `<path d="${h}" fill="none" stroke="${LINE}" stroke-width="2"/>`).join("");
  s += `<circle cx="64" cy="64" r="11" fill="${m.l}" stroke="${LINE}" stroke-width="2.4"/><rect x="60" y="60" width="8" height="8" fill="${LINE}"/>`;
  s += `<circle cx="64" cy="64" r="46" fill="none" stroke="${LINE}" stroke-width="2"/>`;
  return s;
}
