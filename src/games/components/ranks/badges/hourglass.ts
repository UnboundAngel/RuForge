import { f, GOLD, ID, LINE, SW, type Tone } from "./common";

/** Game Time: the hourglass itself, in better material each tier, with more sand already fallen. */
const OBSIDIAN_INLAY = GOLD.b;
const TIERS: { m: Tone; sand: string }[] = [
  { m: { l: "#ecd2a8", b: "#cfa774", d: "#94693e" }, sand: "#e9c98c" },
  { m: { l: "#b77b4c", b: "#8a5230", d: "#5a321b" }, sand: "#e9c98c" },
  { m: { l: "#c7ccd1", b: "#8f979f", d: "#5b626a" }, sand: "#e6c487" },
  { m: { l: "#f2cf7a", b: "#c9973c", d: "#87601d" }, sand: "#e8bf74" },
  { m: { l: "#9aa1a9", b: "#686f77", d: "#3e4349" }, sand: "#e59a54" },
  { m: GOLD, sand: "#f6ecd2" },
  { m: { l: "#7d6c96", b: "#4c405e", d: "#2a2236" }, sand: "#3b2a62" },
];

const GLASS = "M40 27H88C88 47 71 56 67.5 64C71 72 88 81 88 101H40C40 81 57 72 60.5 64C57 56 40 47 40 27Z";

function cap(y: number, h: number, m: Tone, t: number, top: boolean): string {
  let s = `<rect x="26" y="${y}" width="76" height="${h}" rx="3" fill="${m.b}"/>`;
  s += `<rect x="26" y="${y}" width="76" height="3" rx="1.5" fill="${m.l}"/>`;
  s += `<rect x="26" y="${y + h - 3}" width="76" height="3" rx="1.5" fill="${m.d}"/>`;
  if (t >= 1 && t !== 4) s += `<line x1="30" y1="${y + h / 2}" x2="98" y2="${y + h / 2}" stroke="${m.d}" stroke-width="1.5"/>`;
  if (t === 2 || t === 4) for (const x of [32, 96]) s += `<circle cx="${x}" cy="${y + h / 2}" r="2.2" fill="${m.l}" stroke="${m.d}" stroke-width="1"/>`;
  if (t === 5) for (let x = 38; x <= 90; x += 8) s += `<path d="M${x} ${y + h / 2 - 2.5}l2.5 2.5l-2.5 2.5l-2.5-2.5Z" fill="${m.d}"/>`;
  if (t === 6) s += `<line x1="32" y1="${y + h / 2}" x2="96" y2="${y + h / 2}" stroke="${OBSIDIAN_INLAY}" stroke-width="1.6"/><path d="M64 ${y + h / 2 - 3}l3 3l-3 3l-3-3Z" fill="${OBSIDIAN_INLAY}"/>`;
  s += `<rect x="26" y="${y}" width="76" height="${h}" rx="3" fill="none" stroke="${LINE}" stroke-width="${SW}"/>`;
  if (top && t >= 5) s = `<rect x="58" y="${y - 7}" width="12" height="8" rx="2" fill="${m.b}" stroke="${LINE}" stroke-width="${SW}"/><circle cx="64" cy="${y - 10}" r="4" fill="${t === 6 ? OBSIDIAN_INLAY : m.l}" stroke="${LINE}" stroke-width="${SW}"/>` + s;
  if (!top && t >= 5) s += `<rect x="30" y="${y + h - 1}" width="10" height="6" rx="1.5" fill="${m.d}" stroke="${LINE}" stroke-width="2.4"/><rect x="88" y="${y + h - 1}" width="10" height="6" rx="1.5" fill="${m.d}" stroke="${LINE}" stroke-width="2.4"/>`;
  return s;
}

function pillar(x: number, m: Tone, t: number): string {
  let s = `<rect x="${x}" y="26" width="7" height="76" fill="${m.b}"/><rect x="${x}" y="26" width="2.2" height="76" fill="${m.l}"/>`;
  if (t >= 3) for (const y of [40, 64, 88]) s += `<ellipse cx="${x + 3.5}" cy="${y}" rx="5.5" ry="3.2" fill="${m.b}" stroke="${LINE}" stroke-width="2.2"/><ellipse cx="${x + 2.4}" cy="${y - 0.8}" rx="2" ry="1" fill="${m.l}"/>`;
  return s + `<rect x="${x}" y="26" width="7" height="76" fill="none" stroke="${LINE}" stroke-width="${SW}"/>`;
}

export function hourglassBadge(t: number): string {
  const { m, sand } = TIERS[t];
  // the top tier's sand stops halfway: time no longer runs out
  const p = t === 6 ? 0.5 : 0.1 + (t / 6) * 0.75;
  const topY = 64 - (1 - p) * 30;
  const moundTop = 100 - p * 28;
  const id = `${ID}h`;
  let g = `<path d="${GLASS}" fill="#cfe3ee" fill-opacity="0.2"/>`;
  g += `<g clip-path="url(#${id})">`;
  g += `<rect x="38" y="${f(topY)}" width="52" height="${f(64 - topY)}" fill="${sand}"/>`;
  g += `<path d="M36 101L36 ${f(moundTop + 8)}Q64 ${f(moundTop - 6)} 92 ${f(moundTop + 8)}L92 101Z" fill="${sand}"/>`;
  if (t !== 6) g += `<rect x="63" y="63" width="2" height="${f(moundTop - 63)}" fill="${sand}"/>`;
  if (t === 6) {
    const dots = [[52, 52], [70, 49], [61, 57], [76, 55], [57, 88], [72, 84], [64, 93], [50, 95], [80, 94]];
    g += dots.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1 : 1.6}" fill="${OBSIDIAN_INLAY}"/>`).join("");
  }
  g += `</g>`;
  g += `<path d="M46 32C47 44 55 51 59 56" stroke="#fff" stroke-opacity="0.55" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  g += `<path d="${GLASS}" fill="none" stroke="${LINE}" stroke-width="${SW}"/>`;
  let straps = "";
  if (t === 4) for (const y of [38, 90]) straps += `<rect x="30" y="${y - 3}" width="68" height="6" fill="${m.b}" stroke="${LINE}" stroke-width="2.4"/><circle cx="64" cy="${y}" r="1.6" fill="${m.l}"/>`;
  return `<defs><clipPath id="${id}"><path d="${GLASS}"/></clipPath></defs>${pillar(32, m, t)}${pillar(89, m, t)}${g}${straps}${cap(14, 13, m, t, true)}${cap(101, 13, m, t, false)}`;
}
