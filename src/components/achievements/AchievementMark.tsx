import { useId, type ReactNode } from "react";
import type { MarkKey } from "./achievementCatalog";

const W = "#fff";
const B = "#000";
const soft = { fill: W, stroke: W, strokeWidth: 1.6, strokeLinejoin: "round" } as const;
const CAL_CELLS: [number, number][] = [[11, 26], [26, 26], [41, 26], [11, 41], [26, 41], [41, 41]];

/** Shapes in white, cut-outs in black: inside the mask black becomes a hole the texture shows through. */
const GLYPHS: Record<MarkKey, ReactNode> = {
  // A channel's round face with a plus badge, the way a follow reads everywhere else.
  follow: (
    <>
      <circle {...soft} cx="27" cy="22" r="13" />
      <path {...soft} d="M3 58a24 20 0 0 1 48 0z" />
      <circle fill={W} stroke={B} strokeWidth={3.4} paintOrder="stroke" cx="49" cy="43" r="12" />
      <path fill="none" stroke={B} strokeWidth={3.4} strokeLinecap="round" d="M49 37v12M43 43h12" />
    </>
  ),
  // A video drops into the inbox tray; black strokes keep a gap between the tile and the tray front.
  downloads: (
    <>
      <g transform="rotate(-9 32 25)">
        <rect fill={W} stroke={B} strokeWidth={3.4} paintOrder="stroke" x="14" y="12" width="36" height="27" rx="5.5" />
        <path fill={B} stroke={B} strokeWidth={1.6} strokeLinejoin="round" d="M28 19.5v12l10-6z" />
      </g>
      <path fill="none" stroke={W} strokeWidth={3.4} strokeLinecap="round" d="M21 3.5v5.5M31.5 1v6.5M42 1v4" />
      <path
        fill={W}
        stroke={B}
        strokeWidth={3.4}
        paintOrder="stroke"
        strokeLinejoin="round"
        d="M3 36h15l4 8.5h20l4-8.5h15v17a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6z"
      />
    </>
  ),
  data: (
    <>
      <g transform="translate(0 18) rotate(45 22 22)">
        <path fill="none" stroke={W} strokeWidth={11} d="M10 4v18a12 12 0 0 0 24 0V4" />
        <path fill={B} d="M4 9.5h12v3H4zM28 9.5h12v3H28z" />
      </g>
      <path {...soft} d="M33 3.5l10 6-10 6z" />
      <ellipse {...soft} cx="51" cy="25" rx="5" ry="4" transform="rotate(-20 51 25)" />
      <path {...soft} d="M53 24.4V8h2.8c.8 4 6 5 5.5 10-1.5-3-3.5-4-5.5-4v10.4z" />
    </>
  ),
  watch: (
    <>
      <path {...soft} d="M8 28h48v24a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6z" />
      <g transform="rotate(-13 9 25)">
        <path {...soft} d="M9 13h47v9H9z" />
        <path fill={B} d="M19 13l-6 9h6l6-9zM33 13l-6 9h6l6-9zM47 13l-6 9h6l6-9z" />
      </g>
      <path fill={B} stroke={B} strokeWidth={1.5} strokeLinejoin="round" d="M27 35v16l13.5-8z" />
    </>
  ),
  listen: (
    <>
      <rect {...soft} x="14" y="4" width="36" height="56" rx="8" />
      <rect fill={B} x="19" y="9" width="26" height="21" rx="3.5" />
      <g fill={W}>
        <rect x="21.5" y="18" width="3" height="8" rx="1.5" />
        <rect x="26.5" y="13" width="3" height="13" rx="1.5" />
        <rect x="31.5" y="20" width="3" height="6" rx="1.5" />
        <rect x="36.5" y="15" width="3" height="11" rx="1.5" />
        <rect x="41.5" y="17" width="2.5" height="9" rx="1.25" />
      </g>
      <circle fill={B} cx="32" cy="45" r="11" />
      <ellipse fill={W} cx="30" cy="49" rx="3.8" ry="3" transform="rotate(-20 30 49)" />
      <path fill={W} d="M31.3 48V37h2.3c.7 2.9 4 3.8 3.8 7.2-1.1-2-2.5-2.7-3.8-2.7V48z" />
    </>
  ),
  // Days ticked off on a calendar page; today is a play.
  streak: (
    <>
      <rect {...soft} x="6" y="11" width="52" height="47" rx="8" />
      <g fill={B}>
        {CAL_CELLS.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="12" height="12" rx="3" />
        ))}
      </g>
      <path
        fill="none"
        stroke={W}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        d={CAL_CELLS.slice(0, 5).map(([x, y]) => `M${x + 3.2} ${y + 6.3}l2.3 2.3 3.5-4.6`).join("")}
      />
      <path fill={W} stroke={W} strokeWidth={1.2} strokeLinejoin="round" d="M45.2 43.6v6.8l5.6-3.4z" />
      {[18, 40].map((x) => (
        <rect key={x} fill={W} stroke={B} strokeWidth={3} paintOrder="stroke" x={x} y="3" width="6" height="14" rx="3" />
      ))}
    </>
  ),
  playlists: (
    <>
      <path {...soft} d="M4 18a6 6 0 0 1 6-6h44a6 6 0 0 1 6 6v28a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6z" />
      <path fill={B} d="M13 19h38a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3V22a3 3 0 0 1 3-3z" />
      <circle cx="23" cy="27" r="5" fill={W} />
      <circle cx="41" cy="27" r="5" fill={W} />
      <circle cx="23" cy="27" r="1.8" fill={B} />
      <circle cx="41" cy="27" r="1.8" fill={B} />
      <path fill={B} opacity="0.55" d="M17 52l4-8h22l4 8z" />
    </>
  ),
};

/** The flat white family mark with real holes, so the face's texture reads through the glyph. */
export function AchievementMark({ family, className }: { family: MarkKey; className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={className} overflow="visible">
      <defs>
        <mask id={id} maskUnits="userSpaceOnUse" x="-8" y="-8" width="80" height="80">
          <rect x="-8" y="-8" width="80" height="80" fill={B} />
          {GLYPHS[family]}
        </mask>
      </defs>
      <rect x="-8" y="-8" width="80" height="80" fill={W} mask={`url(#${CSS.escape(id)})`} />
    </svg>
  );
}
