import { glyphCursor } from "../cursors";
import { cancelGesture, commitDoc, currentDoc, previewDoc, useEditorDoc } from "../doc/editorDocStore";
import { canvasBg, roundCrop, type Box, type CanvasBg, type P } from "../doc/markTypes";
import { boxOf, unionBox } from "./geom";
import { boxHandles, handleCursor, resizeBox, type BoxHandle } from "./handles";
import type { Tool, ToolEnv } from "./index";

/** Smallest crop side in image px, so a stray drag can't collapse the shot. */
const MIN_PX = 8;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const sameBox = (a: Box | null, b: Box | null) => a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h);
/** A move stays over the image and the canvas the crop already grew; only handles and new boxes grow it. */
const slide = (at: number, len: number, side: number, d: number) => clamp(at + d, Math.min(0, at), Math.max(side - len, at));
const inside = (b: Box, p: P) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

export const cropOrFull = (crop: Box | null, nat: ToolEnv["nat"]): Box => crop ?? { x: 0, y: 0, ...nat };

/** The image plus any canvas the crop grew past it: where marks can be drawn and seen. */
export function canvasArea(crop: Box | null, nat: ToolEnv["nat"]): Box {
  const full = { x: 0, y: 0, ...nat };
  return crop ? (unionBox([full, crop]) ?? full) : full;
}

/** Whole px, past the image edges where it grows the canvas; null for the whole image, undefined when too small to take. */
function fitCrop(b: Box, nat: ToolEnv["nat"]): Box | null | undefined {
  const r = roundCrop(b, nat.w, nat.h);
  if (r.w < Math.min(MIN_PX, nat.w) || r.h < Math.min(MIN_PX, nat.h)) return undefined;
  return r.x === 0 && r.y === 0 && r.w === nat.w && r.h === nat.h ? null : r;
}

/** Shift keeps the start aspect: sides scale the other axis about the center, corners grow from the opposite corner. */
function resizeCrop(from: Box, h: BoxHandle, dx: number, dy: number, keep: boolean): Box {
  const b = resizeBox(from, h, dx, dy);
  if (!keep) return b;
  const r = from.w / from.h;
  if (h.fy === 0.5) return { ...b, y: from.y + (from.h - b.w / r) / 2, h: b.w / r };
  if (h.fx === 0.5) return { ...b, x: from.x + (from.w - b.h * r) / 2, w: b.h * r };
  const s = Math.max(b.w / from.w, b.h / from.h);
  const ax = from.x + (1 - h.fx) * from.w;
  const ay = from.y + (1 - h.fy) * from.h;
  return { x: b.x < ax ? ax - from.w * s : ax, y: b.y < ay ? ay - from.h * s : ay, w: from.w * s, h: from.h * s };
}

const handleAt = (env: ToolEnv, b: Box, p: P) => boxHandles(b).find((h) => Math.max(Math.abs(h.x - p.x), Math.abs(h.y - p.y)) <= env.slop);

/** Enter: the drafted crop lands as one undo entry. Esc and Ctrl+Z drop it, like any open gesture. */
export function applyCrop() {
  const { base, present } = useEditorDoc.getState().history;
  if (!base) return;
  if (sameBox(base.crop, present.crop) && canvasBg(base) === canvasBg(present)) cancelGesture();
  else commitDoc(present);
}

/** Drafted with the crop, so Enter applies both as one undo entry and Esc drops both. */
export function setCanvasBg(bg: CanvasBg) {
  const doc = currentDoc();
  if (canvasBg(doc) !== bg) previewDoc({ ...doc, bg });
}

/**
 * Drafts the crop as a doc preview across drags until Enter: handles resize, inside a crop moves it, anywhere else draws a new box.
 * Marks keep image coordinates, so a crop never moves them.
 */
export const cropTool: Tool = {
  id: "crop",
  cursor: () => glyphCursor("crop", "white"),
  onDown(env, pt) {
    const { crop } = currentDoc();
    const from = cropOrFull(crop, env.nat);
    const h = handleAt(env, from, pt);
    const move = !h && crop != null && inside(from, pt);
    const a = { x: pt.x, y: pt.y };
    const b = { x: pt.x, y: pt.y, shift: false };
    const build = (): Box => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (h) return resizeCrop(from, h, dx, dy, b.shift);
      if (move) return { ...from, x: slide(from.x, from.w, env.nat.w, dx), y: slide(from.y, from.h, env.nat.h, dy) };
      return boxOf(a.x, a.y, b.x, b.y);
    };
    const show = () => {
      const doc = currentDoc();
      const next = fitCrop(build(), env.nat);
      if (next !== undefined && !sameBox(next, doc.crop)) previewDoc({ ...doc, crop: next });
    };
    return {
      onMove(p) {
        b.x = p.x;
        b.y = p.y;
        b.shift = p.shift;
      },
      frame: show,
      overlay: () => ({ marks: [] }),
      onUp: show,
    };
  },
  hover(env, pt) {
    const { crop } = currentDoc();
    const h = handleAt(env, cropOrFull(crop, env.nat), pt);
    if (h) return handleCursor(h);
    return crop && inside(crop, pt) ? "move" : glyphCursor("crop", "white");
  },
};

/** Leaving the crop tool keeps the draft, as Enter would. */
export function bindCropLeave() {
  return useEditorDoc.subscribe((s, prev) => {
    if (prev.tool === "crop" && s.tool !== "crop") applyCrop();
  });
}
