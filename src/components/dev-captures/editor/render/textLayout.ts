import type { Box, Mark, WidthId } from "../doc/markTypes";

export type TextMark = Extract<Mark, { kind: "text" }>;
export type TextLayout = { font: string; size: number; lineH: number; lines: string[]; box: Box };

const SIZE_U = { s: 16, m: 22, l: 30, xl: 40 } as const;
export const textSize = (width: WidthId, u: number) => SIZE_U[width] * u;
const LINE_H = 1.25;
/** Background pill padding, as a share of the font size. */
export const TEXT_PAD = 0.3;
/** The text-mark textarea must use this exact font so the edit and the render line up. */
export const textFont = (size: number) => `600 ${size}px system-ui, "Segoe UI", sans-serif`;

let measureCtx: OffscreenCanvasRenderingContext2D | null | undefined;
function measure(size: number, s: string): number {
  if (measureCtx === undefined) measureCtx = typeof OffscreenCanvas === "undefined" ? null : new OffscreenCanvas(1, 1).getContext("2d");
  // Vitest runs in node with no canvas; an even-width estimate keeps bounds and hits testable there.
  if (!measureCtx) return s.length * 0.55 * size;
  measureCtx.font = textFont(size);
  return measureCtx.measureText(s).width;
}

function wrapParagraph(size: number, para: string, wrap: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of para.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(size, next) > wrap) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  return [...lines, line];
}

const cache = new WeakMap<TextMark, TextLayout>();
export function textLayout(m: TextMark, u: number): TextLayout {
  let lay = cache.get(m);
  if (lay) return lay;
  const size = textSize(m.width, u);
  const font = textFont(size);
  const paras = m.text.split("\n");
  const lines = m.wrap === null ? paras : paras.flatMap((p) => wrapParagraph(size, p, m.wrap as number));
  const w = Math.max(m.wrap ?? 0, ...lines.map((l) => measure(size, l)));
  const pad = m.bg ? TEXT_PAD * size : 0;
  const lineH = size * LINE_H;
  lay = { font, size, lineH, lines, box: { x: m.x - pad, y: m.y - pad, w: w + 2 * pad, h: lines.length * lineH + 2 * pad } };
  cache.set(m, lay);
  return lay;
}
