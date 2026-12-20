import { GOLD, LINE, st, type Tone } from "./common";

/** Videos Watched: framed play-button award plaques that climb in material. No platform logo. */
const WOOD: Tone = { l: "#e2bd8a", b: "#c4955c", d: "#8a6236" };
const WALNUT: Tone = { l: "#9a6a42", b: "#6e4426", d: "#432612" };
const BLACK: Tone = { l: "#4a4a52", b: "#2a2a30", d: "#16161a" };
const SILVERF: Tone = { l: "#eef1f4", b: "#b9c1c9", d: "#7a838c" };

const TIERS: { frame: Tone; mat: string; btn?: Tone; gem?: Tone }[] = [
  { frame: WOOD, mat: "#efe3cc", btn: { l: "#e8c79a", b: "#c9a06a", d: "#93693a" } },
  { frame: WALNUT, mat: "#1f1a17", btn: { l: "#f0b98a", b: "#c47a45", d: "#7f4620" } },
  { frame: BLACK, mat: "#121214", btn: { l: "#ffffff", b: "#c9d0d6", d: "#7d8790" } },
  { frame: BLACK, mat: "#121214", btn: GOLD },
  { frame: SILVERF, mat: "#1a1e24", btn: { l: "#ffffff", b: "#dfe8f0", d: "#9fb0c0" } },
  { frame: BLACK, mat: "#0e1418", gem: { l: "#e8fbff", b: "#8fe0f5", d: "#3a9ab8" } },
  { frame: GOLD, mat: "#1a0e10", gem: { l: "#ffc2c8", b: "#e2323f", d: "#8a1420" } },
];

const TRI = "M56 40L76 53L56 66Z";

function metalButton(m: Tone): string {
  let s = `<rect x="32" y="30" width="64" height="46" rx="13" fill="${m.b}" ${st()}/>`;
  s += `<path d="M38 36Q40 34 46 34H82" stroke="${m.l}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  s += `<path d="M40 72H88" stroke="${m.d}" stroke-width="3" stroke-linecap="round"/>`;
  s += `<path d="${TRI}" fill="${m.d}" ${st(2.2)}/>`;
  return s;
}

function gemButton(g: Tone): string {
  let s = `<rect x="32" y="30" width="64" height="46" rx="13" fill="${g.b}" ${st()}/>`;
  // facets radiate from the cut-out triangle to the corners
  s += `<path d="M35 33L56 40L45 30Z" fill="${g.l}"/><path d="M93 33L76 53L96 46Z" fill="${g.l}" opacity="0.7"/>`;
  s += `<path d="M35 73L56 66L36 50Z" fill="${g.d}"/><path d="M93 73L76 53L96 62Z" fill="${g.d}"/><path d="M56 66L76 53L82 76H50Z" fill="${g.d}" opacity="0.6"/>`;
  s += `<path d="M44 31L56 40M84 31L76 53M33 53L56 53M95 53L76 53M48 75L56 66M80 75L76 53" stroke="${LINE}" stroke-width="1.2" opacity="0.5"/>`;
  s += `<rect x="32" y="30" width="64" height="46" rx="13" fill="none" ${st()}/>`;
  s += `<path d="${TRI}" fill="${g.l}" ${st(2.2)}/>`;
  s += `<path d="M100 22l2.5 5 5 2.5-5 2.5-2.5 5-2.5-5-5-2.5 5-2.5z" fill="#fff" ${st(1.2)}/>`;
  return s;
}

export function plaqueBadge(t: number): string {
  const d = TIERS[t], f = d.frame;
  const plate = (d.btn ?? d.gem) as Tone;
  let s = "";
  s += `<rect x="16" y="8" width="96" height="114" rx="3" fill="${f.b}" ${st()}/>`;
  s += `<path d="M20 12H108" stroke="${f.l}" stroke-width="3" stroke-linecap="round"/>`;
  s += `<path d="M20 118H108" stroke="${f.d}" stroke-width="3" stroke-linecap="round"/>`;
  s += `<rect x="24" y="17" width="80" height="96" fill="${d.mat}" ${st(2.2)}/>`;
  s += d.gem ? gemButton(d.gem) : metalButton(plate);
  // nameplate
  s += `<rect x="40" y="90" width="48" height="13" rx="2" fill="${plate.b}" ${st(2)}/>`;
  s += `<path d="M47 96.5H81" stroke="${plate.d}" stroke-width="2" stroke-linecap="round"/>`;
  return s;
}
