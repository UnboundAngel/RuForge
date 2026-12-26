import { MARK_COLORS, roundCrop, stepRadius, strokeWidth, type Box, type Mark } from "../doc/markTypes";
import { burnRedact, redactBox, redactTile, type RedactMark } from "./redactFill";
import { shapeGeom } from "./shapeGeom";
import { handOutline, highlightOutline, penOutline, traceOutline, tracePoly } from "./strokeOutline";
import { TEXT_PAD, textFont, textLayout, type TextMark } from "./textLayout";

export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type StepMark = Extract<Mark, { kind: "step" }>;
type StrokeMark = Exclude<Mark, { kind: "text" | "step" | "redact" }>;
/** `stroke` marks hand-drawn off: plain geometry stroked round; everything else is one filled outline. */
type Painted = { ink: Path2D; stroke: boolean; area: Path2D | null };

const HIGHLIGHT_ALPHA = 0.4;
const FILL_ALPHA = 0.18;
/** Wing outer ends thin to a point over most of their length, so heads read sharp, not blobby. */
const HEAD_TAPER = 0.7;
const DARK_ON = new Set<Mark["color"]>(["yellow", "white", "orange"]);

function build(m: StrokeMark, u: number, last: boolean): Painted {
  const ink = new Path2D();
  const w = strokeWidth(m.width, u);
  if (m.kind === "pen") traceOutline(ink, penOutline(m.pts, w, m.sim, last));
  if (m.kind === "highlight") traceOutline(ink, highlightOutline(m.pts, w, last));
  if (m.kind === "pen" || m.kind === "highlight") return { ink, stroke: false, area: null };
  const g = shapeGeom(m, u);
  const area = (m.kind === "rect" || m.kind === "ellipse") && m.fill ? new Path2D() : null;
  if (area) tracePoly(area, g.poly, true);
  if (!m.hand) {
    tracePoly(ink, g.poly, g.closed);
    if (g.head) tracePoly(ink, g.head, false);
    return { ink, stroke: true, area };
  }
  traceOutline(ink, handOutline(g.poly, m.seed, w, u, { closed: g.closed }));
  if (g.head) {
    traceOutline(ink, handOutline([g.head[0], g.head[1]], m.seed + 1, w, u, { taper: HEAD_TAPER }));
    traceOutline(ink, handOutline([g.head[2], g.head[1]], m.seed + 2, w, u, { taper: HEAD_TAPER }));
  }
  return { ink, stroke: false, area };
}

/** Black or white, whichever reads on a solid fill of the mark color. */
const inkOn = (m: Mark) => (DARK_ON.has(m.color) ? MARK_COLORS.black : MARK_COLORS.white);

/** Glyph color: the mark color, or black/white on its own color when it has a background. */
export const textInk = (m: TextMark) => (m.bg ? inkOn(m) : MARK_COLORS[m.color]);

function drawText(ctx: Ctx2D, m: TextMark, u: number) {
  const lay = textLayout(m, u);
  if (m.bg) {
    ctx.fillStyle = MARK_COLORS[m.color];
    ctx.beginPath();
    ctx.roundRect(lay.box.x, lay.box.y, lay.box.w, lay.box.h, TEXT_PAD * lay.size);
    ctx.fill();
  }
  ctx.fillStyle = textInk(m);
  ctx.font = lay.font;
  ctx.textBaseline = "top";
  lay.lines.forEach((line, i) => ctx.fillText(line, m.x, m.y + i * lay.lineH));
}

const stepNo = new WeakMap<Mark, number>();
/** Call before painting a doc: a step's number is its place among the steps in creation order. */
export function numberSteps(marks: readonly Mark[]) {
  let n = 0;
  for (const m of marks) if (m.kind === "step") stepNo.set(m, ++n);
}

function drawStep(ctx: Ctx2D, m: StepMark, u: number) {
  const r = stepRadius(m.width, u);
  const label = String(stepNo.get(m) ?? "");
  ctx.fillStyle = MARK_COLORS[m.color];
  ctx.beginPath();
  ctx.arc(m.x, m.y, r, 0, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = inkOn(m);
  ctx.font = textFont(r * (label.length > 1 ? 0.95 : 1.15));
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, m.x, m.y);
  ctx.textAlign = "start";
}

const tiles = new WeakMap<RedactMark, NonNullable<ReturnType<typeof redactTile>>>();
/** Preview only; `paintDoc` burns the real pixels on export. */
function drawRedact(ctx: Ctx2D, m: RedactMark, u: number, live: boolean) {
  const t = tiles.get(m) ?? redactTile(m, u);
  if (!t) return;
  if (!live) tiles.set(m, t);
  const b = redactBox(m);
  ctx.save();
  ctx.beginPath();
  ctx.rect(b.x, b.y, b.w, b.h);
  ctx.clip();
  ctx.imageSmoothingEnabled = t.smooth;
  ctx.drawImage(t.canvas, b.x, b.y, t.canvas.width * t.cell, t.canvas.height * t.cell);
  ctx.restore();
}

const cache = new WeakMap<Mark, Painted>();

/**
 * Draws one mark in image px (the caller sets the transform). `live` is the in-progress mark of a gesture:
 * not cached (its points still grow) and not end-tapered.
 */
export function drawMark(ctx: Ctx2D, m: Mark, u: number, live = false) {
  if (m.kind === "text") return drawText(ctx, m, u);
  if (m.kind === "step") return drawStep(ctx, m, u);
  if (m.kind === "redact") return drawRedact(ctx, m, u, live);
  let p = cache.get(m);
  if (!p) {
    p = build(m, u, !live);
    if (!live) cache.set(m, p);
  }
  const color = MARK_COLORS[m.color];
  ctx.fillStyle = color;
  if (p.area) {
    ctx.globalAlpha = FILL_ALPHA;
    ctx.fill(p.area);
  }
  ctx.globalAlpha = m.kind === "highlight" ? HIGHLIGHT_ALPHA : 1;
  if (p.stroke) {
    ctx.strokeStyle = color;
    ctx.lineWidth = strokeWidth(m.width, u);
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.stroke(p.ink);
  } else ctx.fill(p.ink);
  ctx.globalAlpha = 1;
}

/** The exported canvas in image px of a `w` x `h` image: the crop in whole px, past the image where it grew, or all of it. */
export function exportFrame(crop: Box | null, w: number, h: number): Box {
  if (!crop) return { x: 0, y: 0, w, h };
  const f = roundCrop(crop, w, h);
  return { ...f, w: Math.max(1, f.w), h: Math.max(1, f.h) };
}

/** The image at its place in frame `f`; only the canvas past the image gets `fill`, so a transparent shot stays clear. */
export function paintBase(ctx: Ctx2D, img: CanvasImageSource, nat: { w: number; h: number }, f: Box, fill: string) {
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, f.w, f.h);
  ctx.clearRect(-f.x, -f.y, nat.w, nat.h);
  ctx.drawImage(img, -f.x, -f.y);
}

/** The ctx calls an export makes besides `drawMark`, so a test can stand in for the canvas. */
export type ExportCtx = Pick<Ctx2D, "createImageData" | "putImageData" | "translate"> & { canvas: { width: number; height: number } };

/**
 * Export paint in z order; the canvas shows image px from `at` (the crop corner) at 1:1. A redaction replaces its
 * pixels outright (putImageData skips compositing and the transform), so nothing under it survives in any channel.
 */
export function paintDoc(ctx: ExportCtx, marks: readonly Mark[], u: number, at: { x: number; y: number } = { x: 0, y: 0 }) {
  numberSteps(marks);
  const { width, height } = ctx.canvas;
  ctx.translate(-at.x, -at.y);
  for (const m of marks) {
    if (m.kind !== "redact") {
      drawMark(ctx as Ctx2D, m, u);
      continue;
    }
    const b = redactBox(m);
    const x = Math.max(at.x, b.x);
    const y = Math.max(at.y, b.y);
    const clip = { x, y, w: Math.min(at.x + width, b.x + b.w) - x, h: Math.min(at.y + height, b.y + b.h) - y };
    if (clip.w < 1 || clip.h < 1) continue;
    const img = ctx.createImageData(clip.w, clip.h);
    burnRedact(m, u, img.data, clip);
    ctx.putImageData(img, x - at.x, y - at.y);
  }
  ctx.translate(at.x, at.y);
}
