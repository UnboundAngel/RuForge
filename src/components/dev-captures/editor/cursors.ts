import { MARK_COLORS, type ColorId } from "./doc/markTypes";

type Glyph = "line" | "arrow" | "rect" | "ellipse" | "step" | "redact" | "crop";

const OUTLINE = "rgb(0 0 0 / 0.6)";
const PEN_PATH = "M21.17 6.81a1 1 0 0 0-3.98-3.98L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z";
const CROSS = "M11 3v6M11 13v6M3 11h6M13 11h6";
const GLYPHS: Record<Glyph, string> = {
  line: "<path d='M15 22 22 15'/>",
  arrow: "<path d='M15 22 22 15M18 15h4v4'/>",
  rect: "<rect x='15' y='15' width='7' height='7' rx='1'/>",
  ellipse: "<circle cx='18.5' cy='18.5' r='3.5'/>",
  step: "<path d='M17 15v7M20 15v7M15 17h7M15 20h7'/>",
  redact: "<rect x='15' y='15' width='7' height='7'/><path d='M15 19l4-4M18 22l4-4'/>",
  crop: "<path d='M16 14v7h7M14 16h7v7'/>",
};

const cache = new Map<string, string>();

function svgCursor(key: string, body: string, hx: number, hy: number, fallback: string): string {
  let c = cache.get(key);
  if (!c) {
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'>${body}</svg>`;
    c = `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${hx} ${hy}, ${fallback}`;
    cache.set(key, c);
  }
  return c;
}

/** Per Angel: drawing shows a pen in the ink color, tip on the hotspot; the dark rim keeps white ink visible. */
export const penCursor = (color: ColorId) =>
  svgCursor(`pen:${color}`, `<path d='${PEN_PATH}' fill='${MARK_COLORS[color]}' stroke='${OUTLINE}' stroke-width='1.5'/>`, 2, 22, "crosshair");

/** 16 screen px ring, the eraser's reach. */
export const eraserCursor = () =>
  svgCursor("eraser", `<circle cx='12' cy='12' r='8' stroke='${OUTLINE}' stroke-width='3'/><circle cx='12' cy='12' r='8' stroke='#fff'/>`, 12, 12, "crosshair");

/** Spec 5.2: crosshair on the hotspot plus a small tool glyph in the ink color. */
export const glyphCursor = (glyph: Glyph, color: ColorId) =>
  svgCursor(
    `${glyph}:${color}`,
    `<g stroke='${OUTLINE}' stroke-width='3'><path d='${CROSS}'/>${GLYPHS[glyph]}</g><path d='${CROSS}' stroke='#fff' stroke-width='1.5'/><g stroke='${MARK_COLORS[color]}' stroke-width='1.5'>${GLYPHS[glyph]}</g>`,
    11,
    11,
    "crosshair",
  );
