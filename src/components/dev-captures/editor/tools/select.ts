import { commitDoc, currentDoc, getMark, mapMarks, selectMarks, useEditorDoc } from "../doc/editorDocStore";
import type { Mark } from "../doc/markTypes";
import { hitTop, marksInBox } from "../hit/hitTest";
import { boxOf, DRAG_PX } from "./geom";
import { dragHandle, handleCursor, markHandles, translate, type Handle } from "./handles";
import type { Gesture, Tool, ToolEnv, ToolPoint } from "./index";

/** Grab reach around a handle center, a little past the drawn square. */
const HANDLE_HIT_PX = 7;

function handleAt(env: ToolEnv, pt: ToolPoint): { m: Mark; h: Handle } | null {
  const { selection } = useEditorDoc.getState();
  const [id] = selection;
  const m = selection.size === 1 ? getMark(id) : undefined;
  if (!m) return null;
  const r = HANDLE_HIT_PX * env.px;
  const h = markHandles(m, env.u).find((c) => Math.abs(c.x - pt.x) <= r && Math.abs(c.y - pt.y) <= r);
  return h ? { m, h } : null;
}

const only = (id: string) => new Set([id]);

function handleGesture(env: ToolEnv, m: Mark, h: Handle, pt: ToolPoint): Gesture {
  const x0 = pt.x;
  const y0 = pt.y;
  let dx = 0;
  let dy = 0;
  let shown = m;
  const edited = () => dragHandle(m, h, dx, dy, env.u);
  env.hide(only(m.id));
  return {
    onMove(p) {
      dx = p.x - x0;
      dy = p.y - y0;
    },
    frame(draw) {
      shown = edited();
      draw(shown);
    },
    overlay: () => ({ marks: [shown] }),
    onUp() {
      if (dx || dy) commitDoc(mapMarks(currentDoc(), only(m.id), edited));
    },
  };
}

/** Moves draw the original marks offset, so nothing is rebuilt until release. A tap on a multi-selection narrows it to `tapId`. */
function moveGesture(env: ToolEnv, ids: ReadonlySet<string>, pt: ToolPoint, tapId: string | null): Gesture {
  const x0 = pt.x;
  const y0 = pt.y;
  let dx = 0;
  let dy = 0;
  let moved = false;
  const marks = currentDoc().marks.filter((m) => ids.has(m.id));
  env.hide(ids);
  return {
    onMove(p) {
      dx = p.x - x0;
      dy = p.y - y0;
      moved ||= Math.hypot(dx, dy) >= DRAG_PX * env.px;
    },
    frame(draw) {
      for (const m of marks) draw(m, false, moved ? dx : 0, moved ? dy : 0);
    },
    overlay: () => ({ marks, dx: moved ? dx : 0, dy: moved ? dy : 0 }),
    onUp() {
      if (moved) commitDoc(mapMarks(currentDoc(), ids, (m) => translate(m, dx, dy)));
      else if (tapId) selectMarks([tapId]);
    },
  };
}

function marqueeGesture(env: ToolEnv, pt: ToolPoint, keep: ReadonlySet<string>): Gesture {
  const x0 = pt.x;
  const y0 = pt.y;
  let x1 = x0;
  let y1 = y0;
  const kept = currentDoc().marks.filter((m) => keep.has(m.id));
  const hits = () => marksInBox(env.grid, boxOf(x0, y0, x1, y1));
  return {
    onMove(p) {
      x1 = p.x;
      y1 = p.y;
    },
    overlay: () => ({ marks: [...kept, ...hits()], marquee: boxOf(x0, y0, x1, y1) }),
    onUp: () => selectMarks([...keep, ...hits().map((m) => m.id)]),
  };
}

function straighten(m: Mark): null {
  commitDoc(mapMarks(currentDoc(), only(m.id), (a) => (a.kind === "arrow" ? { ...a, bend: 0 } : a)));
  return null;
}

/** Click selects the topmost mark, Shift+click toggles, empty space draws a marquee, handles edit one mark. */
export const selectTool: Tool = {
  id: "select",
  cursor: () => "default",
  hover(env, pt) {
    const grab = handleAt(env, pt);
    if (grab) return handleCursor(grab.h);
    return hitTop(env.grid, pt.x, pt.y, env.slop) ? "move" : "default";
  },
  onDown(env, pt) {
    const grab = handleAt(env, pt);
    if (grab) return grab.h.id === "bend" && pt.taps > 1 ? straighten(grab.m) : handleGesture(env, grab.m, grab.h, pt);
    const hit = hitTop(env.grid, pt.x, pt.y, env.slop);
    const sel = useEditorDoc.getState().selection;
    if (hit) return pressMark(env, pt, hit, sel);
    if (!pt.shift && sel.size) selectMarks([]);
    return marqueeGesture(env, pt, pt.shift ? sel : new Set());
  },
};

function pressMark(env: ToolEnv, pt: ToolPoint, hit: Mark, sel: ReadonlySet<string>): Gesture | null {
  if (pt.shift) {
    const next = new Set(sel);
    if (!next.delete(hit.id)) next.add(hit.id);
    selectMarks(next);
    return next.has(hit.id) ? moveGesture(env, next, pt, null) : null;
  }
  if (sel.has(hit.id)) return moveGesture(env, sel, pt, sel.size > 1 ? hit.id : null);
  selectMarks([hit.id]);
  return moveGesture(env, only(hit.id), pt, null);
}
