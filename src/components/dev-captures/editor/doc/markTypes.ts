/** Image px. */
export type P = { x: number; y: number };
export type InkPoint = [x: number, y: number, pressure: number];
export type Box = { x: number; y: number; w: number; h: number };

export const MARK_COLORS = {
  red: "#FF3B30",
  orange: "#FF9500",
  yellow: "#FFCC00",
  green: "#34C759",
  blue: "#0A84FF",
  purple: "#BF5AF2",
  white: "#FFFFFF",
  black: "#111111",
} as const;
export type ColorId = keyof typeof MARK_COLORS;
export const COLOR_IDS = Object.keys(MARK_COLORS) as ColorId[];

const WIDTH_U = { s: 2, m: 4, l: 6, xl: 10 } as const;
export type WidthId = keyof typeof WIDTH_U;
export const WIDTH_IDS = Object.keys(WIDTH_U) as WidthId[];

/** Spec 5.3: one u per image so marks read the same on a 1080p and a 4K capture. */
export const sizeUnit = (natW: number, natH: number) => Math.min(3, Math.max(1, Math.min(natW, natH) / 1080));
export const strokeWidth = (width: WidthId, u: number) => WIDTH_U[width] * u;
const STEP_R_U = { s: 12, m: 14, l: 18, xl: 22 } as const;
export const stepRadius = (width: WidthId, u: number) => STEP_R_U[width] * u;

export const REDACT_MODES = ["solid", "noise", "frosted"] as const;
export type RedactMode = (typeof REDACT_MODES)[number];

type Base = { id: string; seed: number; color: ColorId; width: WidthId; hand: boolean };
export type Mark =
  | (Base & { kind: "pen"; pts: readonly InkPoint[]; sim: boolean })
  | (Base & { kind: "highlight"; pts: readonly InkPoint[] })
  | (Base & { kind: "line"; a: P; b: P })
  /** bend: signed px offset of the arc midpoint from the chord midpoint. */
  | (Base & { kind: "arrow"; a: P; b: P; bend: number })
  | (Base & { kind: "rect"; x: number; y: number; w: number; h: number; fill: boolean })
  | (Base & { kind: "ellipse"; cx: number; cy: number; rx: number; ry: number; fill: boolean })
  | (Base & { kind: "text"; x: number; y: number; wrap: number | null; text: string; bg: boolean })
  /** No stored number: it is the mark's place among the steps, so deleting one renumbers the rest. */
  | (Base & { kind: "step"; x: number; y: number })
  /** Carries the Base fields only so restyling a mixed selection stays uniform; it draws with none of them. */
  | (Base & { kind: "redact"; x: number; y: number; w: number; h: number; mode: RedactMode });
type MarkKind = Mark["kind"];

/** What fills the canvas a crop grows past the image edges. */
export const CANVAS_BGS = { white: MARK_COLORS.white, black: MARK_COLORS.black, clear: "transparent" } as const;
export type CanvasBg = keyof typeof CANVAS_BGS;

/** `bg` is absent in docs from before the canvas could grow; they read as white. */
export type CaptureDoc = { v: 1; marks: readonly Mark[]; crop: Box | null; bg?: CanvasBg };
export const EMPTY_DOC: CaptureDoc = { v: 1, marks: [], crop: null };
export const canvasBg = (doc: CaptureDoc): CanvasBg => doc.bg ?? "white";
export const canvasFill = (doc: CaptureDoc) => CANVAS_BGS[canvasBg(doc)];

/** How far a crop may grow the canvas past each edge of a `side` px image, so a fling can't ask for a 50k px export. */
const cropGrowPx = (side: number) => Math.min(4096, Math.max(512, side));
const clampEdge = (v: number, side: number) => Math.min(side + cropGrowPx(side), Math.max(-cropGrowPx(side), Math.round(v)));

/** The crop in whole px, each edge at most `cropGrowPx` past the `w` x `h` image. */
export function roundCrop(b: Box, w: number, h: number): Box {
  const x = clampEdge(b.x, w);
  const y = clampEdge(b.y, h);
  return { x, y, w: clampEdge(b.x + b.w, w) - x, h: clampEdge(b.y + b.h, h) - y };
}

export const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
export const newMarkId = () => crypto.randomUUID();

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isBool = (v: unknown) => typeof v === "boolean";
const nums = (m: Rec, keys: readonly string[]) => keys.every((k) => isNum(m[k]));
const isPt = (v: unknown) => isRec(v) && nums(v, ["x", "y"]);
const isInk = (v: unknown) =>
  Array.isArray(v) && v.length > 0 && v.every((p) => Array.isArray(p) && p.length === 3 && p.every(isNum));

const MODES = new Set<unknown>(REDACT_MODES);
const CHECK: Record<MarkKind, (m: Rec) => boolean> = {
  pen: (m) => isInk(m.pts) && isBool(m.sim),
  highlight: (m) => isInk(m.pts),
  line: (m) => isPt(m.a) && isPt(m.b),
  arrow: (m) => isPt(m.a) && isPt(m.b) && isNum(m.bend),
  rect: (m) => nums(m, ["x", "y", "w", "h"]) && isBool(m.fill),
  ellipse: (m) => nums(m, ["cx", "cy", "rx", "ry"]) && isBool(m.fill),
  text: (m) => nums(m, ["x", "y"]) && (m.wrap === null || isNum(m.wrap)) && typeof m.text === "string" && isBool(m.bg),
  step: (m) => nums(m, ["x", "y"]),
  redact: (m) => nums(m, ["x", "y", "w", "h"]) && MODES.has(m.mode),
};
const KINDS = new Set<unknown>(Object.keys(CHECK));
const COLORS = new Set<unknown>(COLOR_IDS);
const WIDTHS = new Set<unknown>(WIDTH_IDS);
const BGS = new Set<unknown>(Object.keys(CANVAS_BGS));

function isMark(v: unknown): v is Mark {
  if (!isRec(v) || !KINDS.has(v.kind)) return false;
  const seedOk = Number.isInteger(v.seed) && (v.seed as number) >= 0 && (v.seed as number) <= 0xffffffff;
  return typeof v.id === "string" && seedOk && COLORS.has(v.color) && WIDTHS.has(v.width) && isBool(v.hand)
    && CHECK[v.kind as MarkKind](v);
}

/** Sidecar `.marks/<name>.json`. Rounded to 0.01 px so long pen strokes stay far under the 2 MiB write cap. */
export function serializeDoc(doc: CaptureDoc): string {
  return JSON.stringify(doc, (_k, v: unknown) => (typeof v === "number" ? Math.round(v * 100) / 100 : v));
}

/** Drops bad or duplicate-id marks instead of failing the doc, so one corrupt mark never costs the rest. */
export function parseDoc(json: string): CaptureDoc | null {
  let v: unknown;
  try {
    v = JSON.parse(json);
  } catch {
    return null;
  }
  if (!isRec(v) || v.v !== 1 || !Array.isArray(v.marks)) return null;
  const c = v.crop;
  const crop = isRec(c) && nums(c, ["x", "y", "w", "h"]) && (c.w as number) > 0 && (c.h as number) > 0 ? (c as Box) : null;
  const seen = new Set<string>();
  const marks = v.marks.filter((m): m is Mark => isMark(m) && !seen.has(m.id) && !!seen.add(m.id));
  return BGS.has(v.bg) ? { v: 1, marks, crop, bg: v.bg as CanvasBg } : { v: 1, marks, crop };
}
