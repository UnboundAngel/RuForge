import { WIDTH_IDS, type Box, type InkPoint, type Mark, type P } from "../doc/markTypes";
import { markBounds } from "../hit/gridIndex";
import { bendFromPoint, bendPoint } from "../render/arrowGeometry";
import { textLayout, textSize, type TextMark } from "../render/textLayout";
import { boxOf, unionBox } from "./geom";

type Frac = { fx: number; fy: number };
/** Box handles carry where they sit on the box (0, 0.5, 1 per axis), which is also which edges they drag. */
export type Handle = P & ((Frac & { id: "box" }) | { id: "a" | "b" | "bend" });
export type BoxHandle = Extract<Handle, { id: "box" }>;

const BOX_FRACS: readonly (readonly [number, number])[] = [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5]];

export function handleCursor(h: Handle): string {
  if (h.id !== "box") return "move";
  if (h.fx === 0.5) return "ns-resize";
  if (h.fy === 0.5) return "ew-resize";
  return (h.fx - 0.5) * (h.fy - 0.5) > 0 ? "nwse-resize" : "nesw-resize";
}

/** The box resize handles sit on; null for marks edited by their points or only moved. */
function editBox(m: Mark, u: number): Box | null {
  if (m.kind === "rect" || m.kind === "redact") return boxOf(m.x, m.y, m.x + m.w, m.y + m.h);
  if (m.kind === "ellipse") return boxOf(m.cx - m.rx, m.cy - m.ry, m.cx + m.rx, m.cy + m.ry);
  return m.kind === "text" ? textLayout(m, u).box : null;
}

export function markHandles(m: Mark, u: number): Handle[] {
  if (m.kind === "line" || m.kind === "arrow") {
    const hs: Handle[] = [{ id: "a", ...m.a }, { id: "b", ...m.b }];
    if (m.kind === "arrow") hs.push({ id: "bend", ...bendPoint(m.a, m.b, m.bend) });
    return hs;
  }
  const b = editBox(m, u);
  if (!b) return [];
  // Text height follows its lines, so it has no top or bottom handle.
  return boxHandles(b, m.kind === "text" ? BOX_FRACS.filter(([fx]) => fx !== 0.5) : BOX_FRACS);
}

export const boxHandles = (b: Box, fracs = BOX_FRACS): BoxHandle[] =>
  fracs.map(([fx, fy]) => ({ id: "box", fx, fy, x: b.x + fx * b.w, y: b.y + fy * b.h }));

/** `b` with the edges handle `h` holds moved by (dx, dy). */
export const resizeBox = (b: Box, h: Frac, dx: number, dy: number): Box =>
  boxOf(
    b.x + (h.fx === 0 ? dx : 0),
    b.y + (h.fy === 0 ? dy : 0),
    b.x + b.w + (h.fx === 1 ? dx : 0),
    b.y + b.h + (h.fy === 1 ? dy : 0),
  );

/** Overlay frame: the handle box for one resizable mark, ink bounds otherwise; a lone line or arrow shows only handles. */
export function selectionFrame(marks: readonly Mark[], u: number): Box | null {
  const [only] = marks;
  if (marks.length !== 1) return unionBox(marks.map((m) => markBounds(m, u)));
  if (only.kind === "line" || only.kind === "arrow") return null;
  return editBox(only, u) ?? markBounds(only, u);
}

const shift = (p: P, dx: number, dy: number): P => ({ x: p.x + dx, y: p.y + dy });

export function translate(m: Mark, dx: number, dy: number): Mark {
  switch (m.kind) {
    case "pen":
    case "highlight":
      return { ...m, pts: m.pts.map(([x, y, p]): InkPoint => [x + dx, y + dy, p]) };
    case "line":
    case "arrow":
      return { ...m, a: shift(m.a, dx, dy), b: shift(m.b, dx, dy) };
    case "ellipse":
      return { ...m, cx: m.cx + dx, cy: m.cy + dy };
    default:
      return { ...m, x: m.x + dx, y: m.y + dy };
  }
}

function dragPoint(m: Mark, id: "a" | "b" | "bend", p: P): Mark {
  if (m.kind !== "line" && m.kind !== "arrow") return m;
  if (id === "bend") return m.kind === "arrow" ? { ...m, bend: bendFromPoint(m.a, m.b, p) } : m;
  return id === "a" ? { ...m, a: p } : { ...m, b: p };
}

/** Sides set the wrap width; corners step the size preset and keep the opposite corner in place (spec 5.1). */
function resizeText(m: TextMark, from: Box, to: Box, h: Frac, u: number): TextMark {
  const lay = textLayout(m, u);
  const pad = m.x - from.x;
  if (h.fy === 0.5) return { ...m, x: to.x + pad, wrap: Math.max(lay.size, to.w - 2 * pad) };
  const target = (lay.size * to.h) / from.h;
  const near = (w: TextMark["width"]) => Math.abs(textSize(w, u) - target);
  const width = WIDTH_IDS.reduce((best, w) => (near(w) < near(best) ? w : best));
  const r = textSize(width, u) / lay.size;
  const next = { ...m, width, wrap: m.wrap === null ? null : m.wrap * r };
  const nb = textLayout(next, u).box;
  const dx = h.fx === 0 ? from.x + from.w - (nb.x + nb.w) : from.x - nb.x;
  const dy = h.fy === 0 ? from.y + from.h - (nb.y + nb.h) : from.y - nb.y;
  return { ...next, x: next.x + dx, y: next.y + dy };
}

/** The mark after dragging handle `h` by (dx, dy) image px from where the drag started. */
export function dragHandle(m: Mark, h: Handle, dx: number, dy: number, u: number): Mark {
  if (h.id !== "box") return dragPoint(m, h.id, { x: h.x + dx, y: h.y + dy });
  const b = editBox(m, u);
  if (!b) return m;
  const to = resizeBox(b, h, dx, dy);
  if (m.kind === "rect" || m.kind === "redact") return { ...m, ...to };
  if (m.kind === "ellipse") return { ...m, cx: to.x + to.w / 2, cy: to.y + to.h / 2, rx: to.w / 2, ry: to.h / 2 };
  return m.kind === "text" ? resizeText(m, b, to, h, u) : m;
}
