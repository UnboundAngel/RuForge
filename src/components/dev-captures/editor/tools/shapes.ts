import { glyphCursor } from "../cursors";
import { addMark } from "../doc/editorDocStore";
import { newMarkId, newSeed, type Mark, type P } from "../doc/markTypes";
import type { ShapeMark } from "../render/shapeGeom";
import { boxOf, DRAG_PX, snapAngle } from "./geom";
import type { Tool } from "./index";

type ShapeKind = ShapeMark["kind"];
type Mods = { shift: boolean; alt: boolean };

/** Geometry fields of a shape dragged from `a` to `b`. Shift: 15 degree steps or square; Alt: `a` is the center. */
export function shapeFields(kind: ShapeKind, a: P, b: P, { shift, alt }: Mods, fill: boolean) {
  if (kind === "line" || kind === "arrow") {
    const end = shift ? snapAngle(a, b) : b;
    const start = alt ? { x: 2 * a.x - end.x, y: 2 * a.y - end.y } : a;
    return kind === "line" ? { kind, a: start, b: end } : { kind, a: start, b: end, bend: 0 };
  }
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  if (shift) {
    const s = Math.max(Math.abs(dx), Math.abs(dy));
    dx = (Math.sign(dx) || 1) * s;
    dy = (Math.sign(dy) || 1) * s;
  }
  const box = alt ? boxOf(a.x - dx, a.y - dy, a.x + dx, a.y + dy) : boxOf(a.x, a.y, a.x + dx, a.y + dy);
  if (kind === "rect") return { kind, ...box, fill };
  return { kind, cx: box.x + box.w / 2, cy: box.y + box.h / 2, rx: box.w / 2, ry: box.h / 2, fill };
}

function shapeTool(kind: ShapeKind): Tool {
  return {
    id: kind,
    cursor: (color) => glyphCursor(kind, color),
    onDown(env, pt) {
      const { color, width, hand, fill } = env.style;
      const base = { id: newMarkId(), seed: newSeed(), color, width, hand };
      const a = { x: pt.x, y: pt.y };
      const b = { ...a };
      const mods = { shift: false, alt: false };
      const build = () => ({ ...base, ...shapeFields(kind, a, b, mods, fill) }) as Mark;
      const dragged = () => Math.hypot(b.x - a.x, b.y - a.y) >= DRAG_PX * env.px;
      return {
        onMove(p) {
          b.x = p.x;
          b.y = p.y;
          mods.shift = p.shift;
          mods.alt = p.alt;
        },
        frame(draw) {
          if (dragged()) draw(build());
        },
        onUp() {
          if (dragged()) addMark(build());
        },
      };
    },
  };
}

export const lineTool = shapeTool("line");
export const arrowTool = shapeTool("arrow");
export const rectTool = shapeTool("rect");
export const ellipseTool = shapeTool("ellipse");
