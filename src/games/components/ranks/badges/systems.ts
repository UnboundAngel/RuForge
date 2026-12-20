import { GOLD, LINE, st, type Tone } from "./common";

/** Time in Game: each tier is a bigger game system, from a keychain toy to an arcade cabinet. */
const LCD: Tone = { l: "#d3dcb0", b: "#a9b884", d: "#5f6b45" };
function keychain(): string {
  const c = { l: "#9fe0d6", b: "#4fb8a8", d: "#2a7a6e" };
  let s = "";
  s += `<circle cx="64" cy="22" r="8" fill="none" stroke="#c9ced3" stroke-width="4"/><circle cx="64" cy="22" r="8" fill="none" ${st(1.5)}/>`;
  s += `<ellipse cx="64" cy="72" rx="34" ry="40" fill="${c.b}" ${st()}/>`;
  s += `<path d="M38 56A30 34 0 0 1 60 36" stroke="${c.l}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  s += `<rect x="45" y="50" width="38" height="30" rx="6" fill="${LCD.b}" ${st(2.5)}/>`;
  // pixel pet
  s += `<path d="M58 58h12v4h4v8h-4v4h-12v-4h-4v-8h4z" fill="${LCD.d}"/><rect x="60" y="62" width="3" height="3" fill="${LCD.l}"/><rect x="65" y="62" width="3" height="3" fill="${LCD.l}"/>`;
  for (const [x, y] of [[52, 94], [64, 98], [76, 94]]) s += `<circle cx="${x}" cy="${y}" r="5" fill="${c.d}" ${st(2)}/>`;
  return s;
}

function brick(): string {
  const c = { l: "#e4e2dc", b: "#c4c1b8", d: "#8c897f" };
  let s = "";
  s += `<path d="M34 20Q34 12 42 12H86Q94 12 94 20V100Q94 116 78 116H42Q34 116 34 108Z" fill="${c.b}" ${st()}/>`;
  s += `<path d="M38 20Q38 16 42 16H86" stroke="${c.l}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  s += `<rect x="41" y="22" width="46" height="40" rx="4" fill="#5a5a66" ${st(2.5)}/>`;
  s += `<rect x="49" y="28" width="30" height="27" fill="${LCD.b}" ${st(2)}/>`;
  s += `<path d="M53 48h6v-6h6v-6h6v6h4v7z" fill="${LCD.d}"/>`;
  s += `<path d="M47 82h6v-6h6v6h6v6h-6v6h-6v-6h-6z" fill="#2b2b2f" ${st(2)}/>`;
  s += `<circle cx="82" cy="80" r="5.5" fill="#a3245b" ${st(2)}/><circle cx="72" cy="88" r="5.5" fill="#a3245b" ${st(2)}/>`;
  s += `<rect x="54" y="101" width="9" height="3.5" rx="1.75" fill="${c.d}" transform="rotate(-25 58 103)"/><rect x="66" y="101" width="9" height="3.5" rx="1.75" fill="${c.d}" transform="rotate(-25 70 103)"/>`;
  s += `<path d="M78 108l8-8M82 110l7-7" stroke="${c.d}" stroke-width="2" stroke-linecap="round"/>`;
  return s;
}

function cartridge(): string {
  const c = { l: "#8a8a92", b: "#5f5f68", d: "#3a3a40" };
  let s = "";
  s += `<rect x="42" y="26" width="44" height="42" rx="3" fill="#b9b6ae" ${st()}/>`;
  s += `<rect x="48" y="32" width="32" height="22" fill="#d8463a" ${st(2)}/><path d="M52 46h24M52 40h16" stroke="#fff0e0" stroke-width="2.5" stroke-linecap="round"/>`;
  s += `<rect x="12" y="62" width="104" height="44" rx="5" fill="${c.b}" ${st()}/>`;
  s += `<path d="M16 68H112" stroke="${c.l}" stroke-width="3" stroke-linecap="round"/>`;
  s += `<rect x="36" y="60" width="56" height="8" rx="2" fill="${LINE}"/>`;
  s += `<path d="M14 92H114" stroke="${c.d}" stroke-width="2.5"/>`;
  s += `<rect x="24" y="80" width="14" height="6" rx="2" fill="#2b2b2f" ${st(1.5)}/><rect x="42" y="80" width="14" height="6" rx="2" fill="#2b2b2f" ${st(1.5)}/>`;
  s += `<circle cx="100" cy="83" r="3" fill="#d8463a"/>`;
  return s;
}

function disc(): string {
  const c = { l: "#4a4a54", b: "#2c2c34", d: "#18181c" };
  let s = "";
  s += `<circle cx="64" cy="46" r="28" fill="#d6dbe0" ${st()}/>`;
  s += `<path d="M44 34A22 22 0 0 1 60 24" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  s += `<path d="M76 54A16 16 0 0 0 80 40" stroke="#9fc8f0" stroke-width="5" fill="none" stroke-linecap="round"/>`;
  s += `<circle cx="64" cy="46" r="7" fill="#9aa1a8" ${st(2)}/><circle cx="64" cy="46" r="2.5" fill="${LINE}"/>`;
  s += `<rect x="10" y="58" width="108" height="46" rx="6" fill="${c.b}" ${st()}/>`;
  s += `<path d="M14 64H114" stroke="${c.l}" stroke-width="3" stroke-linecap="round"/>`;
  s += `<rect x="24" y="74" width="80" height="6" rx="3" fill="${c.d}" ${st(1.5)}/>`;
  s += `<circle cx="102" cy="93" r="3.5" fill="#4fa3ff"/><rect x="20" y="90" width="18" height="5" rx="2.5" fill="${c.l}"/>`;
  return s;
}

function widescreen(): string {
  const c = { l: "#55555f", b: "#33333b", d: "#1d1d22" };
  let s = "";
  s += `<rect x="6" y="38" width="116" height="56" rx="24" fill="${c.b}" ${st()}/>`;
  s += `<path d="M20 44H108" stroke="${c.l}" stroke-width="3" stroke-linecap="round"/>`;
  s += `<rect x="34" y="44" width="60" height="44" rx="3" fill="#7cc4f0" ${st(2.5)}/>`;
  s += `<path d="M35 76L50 62L60 70L72 56L93 76V87H35Z" fill="#3e8f5a"/><circle cx="82" cy="54" r="4" fill="#ffe08a"/>`;
  s += `<rect x="34" y="44" width="60" height="44" rx="3" fill="none" ${st(2.5)}/>`;
  for (const [x, y] of [[20, 56], [108, 78]]) s += `<circle cx="${x}" cy="${y}" r="7" fill="${c.d}" ${st(2)}/><circle cx="${x}" cy="${y}" r="3" fill="${c.l}"/>`;
  s += `<path d="M17 76h4v-4h4v4h4v4h-4v4h-4v-4h-4z" fill="${c.d}" ${st(1.5)}/>`;
  for (const [x, y] of [[108, 50], [102, 56], [114, 56], [108, 62]]) s += `<circle cx="${x}" cy="${y}" r="3" fill="#e6e6ea" ${st(1.5)}/>`;
  return s;
}

function tower(): string {
  const c = { l: "#6a6a76", b: "#3c3c46", d: "#18181c" };
  let s = "";
  s += `<rect x="38" y="112" width="10" height="6" fill="${c.d}" ${st(2)}/><rect x="80" y="112" width="10" height="6" fill="${c.d}" ${st(2)}/>`;
  s += `<rect x="30" y="10" width="68" height="104" rx="5" fill="${c.b}" ${st()}/>`;
  s += `<rect x="38" y="18" width="52" height="88" rx="2" fill="#263244" ${st(2)}/>`;
  s += `<path d="M42 22L58 22L42 50Z" fill="#fff" opacity="0.12"/>`;
  const rings = ["#ff5a7a", "#a46bff", "#3fd0ff"];
  [38, 62, 86].forEach((y, i) => {
    s += `<circle cx="64" cy="${y}" r="11" fill="${c.d}" stroke="${rings[i]}" stroke-width="3"/>`;
    s += `<path d="M64 ${y - 7}Q70 ${y - 2} 64 ${y}Q58 ${y + 2} 64 ${y + 7}M57 ${y}Q62 ${y - 6} 64 ${y}Q66 ${y + 6} 71 ${y}" stroke="${c.l}" stroke-width="2" fill="none"/>`;
    s += `<circle cx="64" cy="${y}" r="2.5" fill="${rings[i]}"/>`;
  });
  s += `<path d="M34 14H94" stroke="${c.l}" stroke-width="2" stroke-linecap="round"/>`;
  return s;
}

function cabinet(): string {
  const body = { l: "#7d6c96", b: "#4c405e", d: "#2a2236" };
  let s = "";
  s += `<path d="M28 26H100V62L110 74V116H18V74L28 62Z" fill="${body.b}" ${st()}/>`;
  s += `<rect x="26" y="8" width="76" height="20" rx="3" fill="${GOLD.b}" ${st()}/>`;
  s += `<path d="M30 12H98" stroke="${GOLD.l}" stroke-width="3" stroke-linecap="round"/>`;
  s += `<path d="M58 18l6-5 6 5-6 5z" fill="${GOLD.d}"/>`;
  s += `<rect x="36" y="32" width="56" height="30" rx="3" fill="#1d1630" ${st(2.5)}/>`;
  s += `<path d="M44 52h6v-6h6v6M66 42h6v6h6v-6M50 40h4" stroke="#6ef0c0" stroke-width="3" fill="none"/>`;
  s += `<path d="M28 62H100L110 74H18Z" fill="${body.l}" ${st(2.5)}/>`;
  s += `<rect x="38" y="62" width="2.5" height="8" fill="#c9ced3"/><circle cx="39" cy="61" r="4" fill="${GOLD.b}" ${st(1.5)}/>`;
  for (const [x, y] of [[62, 68], [72, 66], [82, 68], [92, 70]]) s += `<ellipse cx="${x}" cy="${y}" rx="3.5" ry="2.2" fill="${GOLD.l}" ${st(1.5)}/>`;
  s += `<rect x="50" y="84" width="28" height="24" rx="2" fill="${body.d}" ${st(2)}/>`;
  s += `<rect x="56" y="90" width="4" height="8" rx="1" fill="${GOLD.b}"/><rect x="68" y="90" width="4" height="8" rx="1" fill="${GOLD.b}"/>`;
  s += `<path d="M20 76V114M108 76V114" stroke="${GOLD.b}" stroke-width="2"/>`;
  return s;
}

const DRAW: (() => string)[] = [keychain, brick, cartridge, disc, widescreen, tower, cabinet];
export function systemsBadge(t: number): string {
  return DRAW[t]();
}
