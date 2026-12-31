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
  around: `
    <rect class="b2" x="8" y="8" width="62" height="35" rx="5"/><path class="t" d="M34 18.5l12 7-12 7z"/>
    <rect class="t" x="77" y="10" width="35" height="4.5" rx="2.25"/><rect class="m" x="77" y="19" width="31" height="3.5" rx="1.75"/><rect class="m" x="77" y="26.5" width="35" height="3.5" rx="1.75"/><rect class="m" x="77" y="34" width="22" height="3.5" rx="1.75"/>
    <circle class="ac" cx="14" cy="55" r="5.5"/><rect class="b1" x="24" y="49" width="88" height="12" rx="6"/><rect class="m" x="31" y="53.25" width="48" height="3.5" rx="1.75"/>`,
  lighter: `
    <rect class="b1" x="8" y="8" width="42" height="52" rx="7"/><rect class="b2" x="13" y="13" width="32" height="27" rx="4"/>
    <rect class="t" x="13" y="45" width="24" height="4" rx="2"/><rect class="m" x="13" y="52.5" width="16" height="3" rx="1.5"/>
    <path class="at" d="M58 14C74 14 74 52 92 52H112V60H58Z"/><path class="ska" d="M58 14C74 14 74 52 92 52H112"/>
    <circle class="ac" cx="75" cy="33" r="4.5"/>`,
  resting: `
    <rect class="b2" x="6" y="19" width="30" height="30" rx="6"/><rect class="b2" x="84" y="19" width="30" height="30" rx="6"/>
    <path class="m" d="M17 28l10 6-10 6zM95 28l10 6-10 6z"/>
    <rect class="b1" x="41" y="15" width="38" height="38" rx="8"/><path class="ac" d="M58 24a11 11 0 1 0 12 14A10 10 0 0 1 58 24z"/>
    <path class="sk" d="M69 6h6l-6 7h6"/>`,
  sharing: `
    <circle class="b1" cx="33" cy="34" r="24"/><path class="ska" d="M33 14a20 20 0 0 1 19 26"/>
    <path class="t" d="M25 24h16v7a8 8 0 0 1-16 0zM31 38h4v5h-4zM27 43h12v3H27z"/><path class="sk" d="M25 26h-4c0 5 2 7 5 7M41 26h4c0 5-2 7-5 7"/>
    <rect class="ac" x="68" y="23" width="42" height="22" rx="11"/>
    <circle class="f" cx="99" cy="34" r="8"/>`,
  goback: `
    <rect class="b1" x="8" y="8" width="104" height="52" rx="9"/>
    <path class="ska" d="M47 23a17 17 0 1 1-4 13"/><path class="ska" d="M46 13v11h11"/>
    <path class="sk hv" d="M60 26v14M54 35l6 6 6-6"/>`,
  resize: `
    <rect class="sk dash" x="9" y="7" width="102" height="54" rx="8"/>
    <rect class="b2" x="9" y="7" width="68" height="36" rx="7"/><rect class="ac" x="15" y="13" width="24" height="24" rx="4"/>
      <rect class="t" x="45" y="17" width="24" height="4" rx="2"/><rect class="m" x="45" y="25" width="16" height="3.5" rx="1.75"/>
    <path class="cur" d="M73 39v17l4.5-4 3.5 7 3-1.5-3.5-7h6z"/>`,
  volume: `
    <rect class="b1" x="6" y="13" width="108" height="42" rx="10"/>
    <path class="t" d="M16 29h7l9-8v26l-9-8h-7z"/><path class="sk hv" d="M38 28a9 9 0 0 1 0 12"/><path class="sk hv" d="M43 23a16 16 0 0 1 0 22"/>
    <rect class="b2" x="56" y="31" width="50" height="6" rx="3"/><rect class="ac" x="56" y="31" width="25" height="6" rx="3"/>`,
  privacy: `
    <path class="at" d="M30 9l20 7v16c0 13-9 22-20 27-11-5-20-14-20-27V16z"/><path class="ska" d="M21 34l7 7 12-14"/>
    <rect class="t" x="62" y="14" width="24" height="4.5" rx="2.25"/><rect class="ac" x="96" y="11.5" width="17" height="9.5" rx="4.75"/>
    <rect class="m" x="62" y="32" width="28" height="4.5" rx="2.25"/><rect class="b2" x="96" y="29.5" width="17" height="9.5" rx="4.75"/>
    <rect class="m" x="62" y="50" width="20" height="4.5" rx="2.25"/><rect class="ac" x="96" y="47.5" width="17" height="9.5" rx="4.75"/>`,
  spoken: `
    <rect class="b1" x="8" y="7" width="104" height="18" rx="9"/><circle class="sk hv" cx="20" cy="15" r="4"/><path class="sk hv" d="M23 18l3.5 3.5"/><rect class="t" x="33" y="14" width="34" height="4.5" rx="2.25"/>
    <rect class="m" x="10" y="35" width="25" height="5" rx="2.5"/><rect class="ac" x="40" y="33" width="36" height="9" rx="4.5"/><rect class="m" x="81" y="35" width="29" height="5" rx="2.5"/>
    <rect class="b2" x="10" y="54" width="100" height="4" rx="2"/><circle class="ac" cx="28" cy="56" r="5"/>`,
  speeds: `
    <path class="sk" d="M62 14a26 26 0 0 1 0 40"/><path class="sk" opacity=".5" d="M71 10a34 34 0 0 1 0 48"/>
    <circle class="b2" cx="37" cy="34" r="26"/><path class="sk" d="M20 34a17 17 0 0 1 17-17M54 34a17 17 0 0 1-17 17"/><circle class="ac" cx="37" cy="34" r="9"/><circle class="f" cx="37" cy="34" r="2.5"/>
    <path class="t" d="M87 24l11 10-11 10zM99 24l11 10-11 10z"/>`,
  counted: `
    <rect class="b1" x="8" y="7" width="76" height="54" rx="8"/><path class="t" d="M35 20l17 10-17 10z"/>
    <rect class="ac" x="15" y="50" width="62" height="5" rx="2.5"/>
    <circle class="f" cx="91" cy="34" r="21"/><circle class="ac" cx="91" cy="34" r="17"/><path class="tick" d="M83 34.5l5.5 5.5 10.5-11.5"/>`,
  like: `
    <rect class="b1" x="8" y="7" width="104" height="54" rx="8"/><rect class="b2" x="16" y="51" width="88" height="4" rx="2"/><rect class="m" x="16" y="51" width="38" height="4" rx="2"/>
    <path class="ac" d="M65.25 19.1L63.7 25.5h9a3.1 3.1 0 0 1 3 4l-3.6 12.4a3.1 3.1 0 0 1-3 2.2H55.2V24.7L60.6 13a4.85 4.85 0 0 1 4.65 6.1zM47.4 25.5h4.7v18.6h-4.7a2.3 2.3 0 0 1-2.3-2.3v-14a2.3 2.3 0 0 1 2.3-2.3z"/>`,
  generic: `
    <rect class="b1" x="6" y="6" width="108" height="9" rx="3"/>
    <rect class="b1" x="6" y="19" width="20" height="43" rx="4"/>
    <rect class="mv b2 lift" x="30" y="19" width="84" height="19" rx="4"/>
    <rect class="b1" x="30" y="42" width="40" height="20" rx="4"/><rect class="b1" x="74" y="42" width="40" height="20" rx="4"/>`,
};

export type ArtName = keyof typeof ART;

/** First keyword found in the headline or area wins; order matters where words overlap ("tip" sits after "tooltip"). */
const KEYWORDS: [string, ArtName][] = [
  ['sit around the video', 'around'],
  ['lighter music miniplayer', 'lighter'],
  ['tired of', 'resting'],
  ['share how you use', 'sharing'],
  ['undo a yt-dlp', 'goback'],
  ['miniplayer in your size', 'resize'],
  ['volume on', 'volume'],
  ['privacy settings', 'privacy'],
  ['what was said', 'spoken'],
  ['slowed', 'speeds'],
  ['count on youtube', 'counted'],
  ['like videos', 'like'],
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
