import { f, GOLD, ID, LINE, SW } from "./common";

/** Game Variety: a folded map that opens up a panel at a time, gaining terrain and stops. */
const TIERS = [
  { n: 1, p: "#f4efe2", s: "#ddd3bd" },
  { n: 2, p: "#f1e8d2", s: "#d8caa9" },
  { n: 3, p: "#ede0c0", s: "#d2bf96" },
  { n: 4, p: "#e8d6ad", s: "#cbb383" },
  { n: 4, p: "#e3cc9b", s: "#c4a771" },
  { n: 4, p: "#dcbf87", s: "#b8975f" },
  { n: 4, p: "#d6b679", s: "#ae8a52" },
];

const STOPS = [1, 2, 3, 4, 4, 5, 5];

export function mapBadge(t: number): string {
  const d = TIERS[t];
  const pw = d.n === 1 ? 40 : 26;
  const W = pw * d.n;
  const x0 = 64 - W / 2;
  const top = (i: number) => (i % 2 ? 26 : 22);
  const bot = (i: number) => (i % 2 ? 102 : 106);
  const panels: { d: string; fill: string }[] = [];
  for (let i = 0; i < d.n; i++) {
    const a = x0 + i * pw;
    const b = a + pw;
    panels.push({ d: `M${a} ${top(i)}L${b} ${top(i + 1)}L${b} ${bot(i + 1)}L${a} ${bot(i)}Z`, fill: i % 2 ? d.s : d.p });
  }
  const id = `${ID}m`;
  let s = `<defs><clipPath id="${id}">${panels.map((p) => `<path d="${p.d}"/>`).join("")}</clipPath></defs>`;
  s += panels.map((p) => `<path d="${p.d}" fill="${p.fill}"/>`).join("");
  s += `<g clip-path="url(#${id})">`;
  // land and water appear once the map is wide enough to need them
  if (t >= 2) s += `<path d="M${x0 - 4} 76C${x0 + 14} 70 ${x0 + 20} 84 ${x0 + 34} 80C${x0 + 48} 76 ${x0 + 52} 90 ${x0 + W + 4} 86V104H${x0 - 4}Z" fill="#8fb2b8" opacity="0.75"/>`;
  if (t >= 4) s += `<path d="M${x0 + W - 30} 26C${x0 + W - 22} 40 ${x0 + W - 6} 38 ${x0 + W + 4} 46V26Z" fill="#8fb2b8" opacity="0.75"/>`;
  if (t >= 3) for (let k = 0; k < 3; k++) s += `<path d="M${x0 + 12 + k * 9} ${52 + (k % 2) * 4}l4 -7l4 7" fill="none" stroke="#7a5a35" stroke-width="1.6" stroke-linejoin="round"/>`;
  if (t >= 4) {
    const cx = x0 + W - 13;
    const cy = 88;
    s += `<circle cx="${cx}" cy="${cy}" r="7" fill="none" stroke="#7a5a35" stroke-width="1.2"/><path d="M${cx} ${cy - 10}L${cx + 2.2} ${cy}L${cx} ${cy + 10}L${cx - 2.2} ${cy}Z" fill="#7a5a35"/>`;
  }
  const stops = STOPS[t];
  const pts = Array.from({ length: stops }, (_, i) => {
    const u = stops === 1 ? 0.5 : 0.12 + (0.76 * i) / (stops - 1);
    return [x0 + W * u, 62 + Math.sin(i * 1.9 + 0.5) * 12] as const;
  });
  if (pts.length > 1) s += `<path d="M${pts.map((p) => p.map(f).join(" ")).join("L")}" fill="none" stroke="#b5372b" stroke-width="2" stroke-dasharray="3 3" stroke-linecap="round"/>`;
  s += `</g>`;
  s += panels.map((p) => `<path d="${p.d}" fill="none" stroke="${LINE}" stroke-width="${SW}" stroke-linejoin="round"/>`).join("");
  // a single panel shows the folded stack behind it so it does not read as a blank card
  if (d.n === 1) for (const k of [1, 2, 3]) s = `<path d="M${x0 + W + k * 2.5} ${22 + k * 2}V${106 - k * 2}" stroke="${LINE}" stroke-width="1.2"/><path d="M${x0 + W} ${22 + k * 2}H${x0 + W + k * 2.5}V${106 - k * 2}H${x0 + W}Z" fill="${d.s}"/>` + s;
  if (t === 6) s += `<path d="${panels.map((p) => p.d).join("")}" fill="none" stroke="${GOLD.b}" stroke-width="1.4" transform="translate(64 64) scale(0.9) translate(-64 -64)"/>`;
  for (const [x, y] of pts) s += `<line x1="${f(x)}" y1="${f(y)}" x2="${f(x)}" y2="${f(y - 8)}" stroke="${LINE}" stroke-width="1.6"/><circle cx="${f(x)}" cy="${f(y - 9)}" r="3.6" fill="#d9483a" stroke="${LINE}" stroke-width="1.8"/>`;
  if (t === 6) s += `<circle cx="${x0 + W - 6}" cy="100" r="9" fill="#a3262a" stroke="${LINE}" stroke-width="${SW}"/><circle cx="${x0 + W - 6}" cy="100" r="4.5" fill="none" stroke="#d6574f" stroke-width="1.4"/>`;
  return s;
}
