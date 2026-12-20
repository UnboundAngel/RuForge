/** Mini UI drawings for front end changelog groups, on a 120x68 grid. Classes map to tokens in tileArt.css; `mv` parts move on hover. */
const ART = {
  queue: `
    <g><rect class="ac" x="10" y="9" width="14" height="14" rx="3"/><rect class="t" x="30" y="11" width="44" height="4" rx="2"/><rect class="b2" x="30" y="18" width="28" height="3" rx="1.5"/>
      <rect class="ac eq" x="96" y="12" width="3" height="10" rx="1"/><rect class="ac eq" x="101" y="9" width="3" height="13" rx="1"/><rect class="ac eq" x="106" y="14" width="3" height="8" rx="1"/></g>
    <g class="mv q2"><rect class="b2" x="10" y="27" width="14" height="14" rx="3"/><rect class="m" x="30" y="29" width="38" height="4" rx="2"/><rect class="b2" x="30" y="36" width="24" height="3" rx="1.5"/><rect class="b2" x="98" y="32" width="10" height="3" rx="1.5"/></g>
    <g class="mv q3"><rect class="b2" x="10" y="45" width="14" height="14" rx="3"/><rect class="m" x="30" y="47" width="46" height="4" rx="2"/><rect class="b2" x="30" y="54" width="30" height="3" rx="1.5"/><rect class="b2" x="98" y="50" width="10" height="3" rx="1.5"/></g>`,
  tags: `
    <rect class="b1" x="10" y="14" width="30" height="15" rx="7.5"/><text class="tx" x="25" y="24" text-anchor="middle">lofi</text>
    <rect class="at" x="44" y="14" width="38" height="15" rx="7.5"/><text class="tx a" x="63" y="24" text-anchor="middle">focus</text>
    <rect class="b1" x="86" y="14" width="22" height="15" rx="7.5"/><text class="tx" x="97" y="24.5" text-anchor="middle">+</text>
    <rect class="b1" x="10" y="35" width="36" height="15" rx="7.5"/><text class="tx" x="28" y="45" text-anchor="middle">chill</text>
    <g class="mv pop"><rect class="at" x="50" y="35" width="40" height="15" rx="7.5"/><text class="tx a" x="70" y="45" text-anchor="middle">night</text></g>`,
  sidebar: `
    <rect class="b1" x="6" y="6" width="42" height="56" rx="7"/>
    <rect class="mv hl down14" x="9" y="10" width="36" height="13" rx="4"/>
    <rect class="ac" x="12" y="12" width="9" height="9" rx="2"/><rect class="t" x="24" y="14.5" width="17" height="3.5" rx="1.75"/>
    <rect class="b2" x="12" y="26" width="9" height="9" rx="2"/><rect class="m" x="24" y="28.5" width="14" height="3.5" rx="1.75"/>
    <rect class="b2" x="12" y="40" width="9" height="9" rx="2"/><rect class="m" x="24" y="42.5" width="16" height="3.5" rx="1.75"/>
    <rect class="b2" x="54" y="10" width="58" height="22" rx="5"/>
    <rect class="b1" x="54" y="37" width="17" height="17" rx="4"/><rect class="b1" x="74.5" y="37" width="17" height="17" rx="4"/><rect class="b1" x="95" y="37" width="17" height="17" rx="4"/>`,
  segments: `
    <rect class="b1" x="14" y="9" width="92" height="15" rx="7.5"/>
    <rect class="mv at right30" x="16" y="11" width="29" height="11" rx="5.5"/>
    <rect class="m" x="23" y="15" width="15" height="3" rx="1.5"/><rect class="m" x="53" y="15" width="15" height="3" rx="1.5"/><rect class="m" x="83" y="15" width="15" height="3" rx="1.5"/>
    <rect class="b2" x="14" y="31" width="28" height="28" rx="5"/><rect class="b2" x="46" y="31" width="28" height="28" rx="5"/><rect class="b2" x="78" y="31" width="28" height="28" rx="5"/>
    <rect class="ac" x="18" y="52" width="12" height="3" rx="1.5"/>`,
  menu: `
    <rect class="b2" x="8" y="10" width="56" height="32" rx="5"/><path class="m" d="M31 21l9 5-9 5z"/>
    <rect class="b2" x="8" y="46" width="40" height="4" rx="2"/><rect class="b2" x="8" y="54" width="26" height="3" rx="1.5"/>
    <rect class="b1" x="48" y="20" width="64" height="42" rx="7"/>
    <rect class="mv hl down9" x="51" y="23" width="58" height="9" rx="3"/>
    <rect class="t" x="56" y="26" width="34" height="3" rx="1.5"/><rect class="m" x="56" y="35" width="40" height="3" rx="1.5"/><rect class="m" x="56" y="44" width="28" height="3" rx="1.5"/><rect class="m" x="56" y="53" width="36" height="3" rx="1.5"/>`,
  titlebar: `
    <rect class="b1" x="6" y="8" width="108" height="15" rx="5"/>
    <rect class="ac" x="11" y="12" width="7" height="7" rx="2"/>
    <rect class="b2" x="40" y="12" width="36" height="7" rx="3.5"/>
    <rect class="hl" x="79" y="10.5" width="10" height="10" rx="3"/><path class="sk" d="M82 17.5h4M84 13v1"/>
    <path class="sk" d="M94 15.5h4M101 13.5h4v4h-4zM108 13.5l3 3m0-3l-3 3"/>
    <g class="mv lift"><path class="b2" d="M84 26l3 3h-6z"/><rect class="b2" x="62" y="29" width="46" height="12" rx="6"/><rect class="t" x="69" y="33.5" width="32" height="3" rx="1.5"/></g>
    <rect class="b1" x="6" y="46" width="50" height="14" rx="4"/><rect class="b1" x="60" y="46" width="54" height="14" rx="4"/>`,
  drag: `
    <rect class="b1" x="6" y="8" width="72" height="52" rx="7"/>
    <rect class="b2" x="12" y="14" width="28" height="17" rx="3"/><rect class="b2" x="44" y="14" width="28" height="17" rx="3"/>
    <rect class="b2" x="12" y="36" width="28" height="17" rx="3"/><rect class="hl" x="44" y="36" width="28" height="17" rx="3"/>
    <g class="mv drag"><rect class="b2" x="62" y="24" width="38" height="22" rx="4"/><rect class="ac" x="62" y="42" width="38" height="4" rx="2"/><path class="m" d="M78 31l6 4-6 4z"/>
      <path class="cur" d="M94 40v12l3-3 2.5 5 2-1-2.5-5h4.5z"/></g>`,
  icons: `
    <g class="mv ic" style="--i:0"><rect class="b1" x="24" y="12" width="18" height="18" rx="5"/><circle class="sk" cx="33" cy="21" r="4.5"/></g>
    <g class="mv ic" style="--i:1"><rect class="b1" x="51" y="12" width="18" height="18" rx="5"/><path class="ska" d="M55.5 21.5l3 3 6-6.5"/></g>
    <g class="mv ic" style="--i:2"><rect class="b1" x="78" y="12" width="18" height="18" rx="5"/><path class="sk" d="M87 16l5 9h-10z"/></g>
    <g class="mv ic" style="--i:3"><rect class="b1" x="24" y="38" width="18" height="18" rx="5"/><rect class="sk" x="29" y="43" width="8" height="8" rx="1.5"/></g>
    <g class="mv ic" style="--i:4"><rect class="b1" x="51" y="38" width="18" height="18" rx="5"/><path class="sk" d="M55 47h10M60 42v10"/></g>
    <g class="mv ic" style="--i:5"><rect class="b1" x="78" y="38" width="18" height="18" rx="5"/><path class="sk" d="M83 50l4-7 4 7"/></g>`,
  star: `
    <rect class="b1" x="8" y="13" width="104" height="42" rx="9"/>
    <path class="mv ac spin" d="M25 24.5l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2-4.5-4.4 6.2-.9z"/>
    <rect class="t" x="42" y="22" width="52" height="4" rx="2"/><rect class="m" x="42" y="30" width="40" height="3" rx="1.5"/>
    <rect class="at" x="42" y="38" width="28" height="9" rx="4.5"/><rect class="b2" x="74" y="38" width="22" height="9" rx="4.5"/>`,
  equalizer: `
    <g class="mv base"><path d="M10 40C24 40 30 22 44 24S68 46 82 42 100 26 110 28V58H10Z" class="at"/><path class="ska" d="M10 40C24 40 30 22 44 24S68 46 82 42 100 26 110 28"/></g>
    <g class="mv alt"><path d="M10 40C24 40 30 30 44 32S68 36 82 32 100 26 110 28V58H10Z" class="at"/><path class="ska" d="M10 40C24 40 30 30 44 32S68 36 82 32 100 26 110 28"/></g>
    <circle class="mv ac dy1" cx="44" cy="24" r="3.5"/><circle class="mv ac dy2" cx="82" cy="42" r="3.5"/>`,
  presence: `
    <rect class="b1" x="8" y="11" width="104" height="46" rx="9"/>
    <rect class="ac" x="14" y="17" width="22" height="22" rx="5"/>
    <rect class="t" x="42" y="20" width="46" height="4" rx="2"/><rect class="m" x="42" y="28" width="32" height="3" rx="1.5"/><rect class="b2" x="42" y="34" width="22" height="3" rx="1.5"/>
    <rect class="b2" x="14" y="46" width="92" height="3.5" rx="1.75"/><rect class="mv ac grow" x="14" y="46" width="34" height="3.5" rx="1.75"/>`,
  generic: `
    <rect class="b1" x="6" y="6" width="108" height="9" rx="3"/>
    <rect class="b1" x="6" y="19" width="20" height="43" rx="4"/>
    <rect class="mv b2 lift" x="30" y="19" width="84" height="19" rx="4"/>
    <rect class="b1" x="30" y="42" width="40" height="20" rx="4"/><rect class="b1" x="74" y="42" width="40" height="20" rx="4"/>`,
};

export type ArtName = keyof typeof ART;

/** First keyword found in the headline or area wins; order matters where words overlap ("tip" sits after "tooltip"). */
const KEYWORDS: [string, ArtName][] = [
  ['queue', 'queue'],
  ['tag', 'tags'],
  ['sidebar', 'sidebar'],
  ['segment', 'segments'],
  ['recent', 'segments'],
  ['menu', 'menu'],
  ['title bar', 'titlebar'],
  ['tooltip', 'titlebar'],
  ['drag', 'drag'],
  ['icon', 'icons'],
  ['visual fix', 'icons'],
  // Not bare "star": it hides inside "started" and "Starter".
  ['github star', 'star'],
  ['tip', 'star'],
  ['equaliz', 'equalizer'],
  ['discord', 'presence'],
];

export function tileArtName(text: string): ArtName {
  const lower = text.toLowerCase();
  return KEYWORDS.find(([word]) => lower.includes(word))?.[1] ?? 'generic';
}

export const tileArtSvg = (name: ArtName): string => ART[name];
