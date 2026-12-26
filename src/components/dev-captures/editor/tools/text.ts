import { addMark, commitDoc, currentDoc, mapMarks, removeMarks } from "../doc/editorDocStore";
import { newMarkId, newSeed } from "../doc/markTypes";
import { hitTop } from "../hit/hitTest";
import { textLayout, type TextMark } from "../render/textLayout";
import { boxOf, DRAG_PX } from "./geom";
import type { Tool } from "./index";

/** Click places a text box, a drag sets its wrap width; clicking a text mark edits it. */
export const textTool: Tool = {
  id: "text",
  cursor: () => "text",
  onDown(env, pt) {
    const hit = hitTop(env.grid, pt.x, pt.y, env.slop);
    if (hit?.kind === "text") {
      env.editText(hit, false);
      return null;
    }
    const { color, width, hand, fill } = env.style;
    const x0 = pt.x;
    const y0 = pt.y;
    let x1 = x0;
    const draft: TextMark = { kind: "text", id: newMarkId(), seed: newSeed(), color, width, hand, x: x0, y: y0, wrap: null, text: "", bg: fill };
    const half = textLayout(draft, env.u).lineH / 2;
    const line = () => boxOf(x0, y0 - half, x1, y0 + half);
    const wide = () => Math.abs(x1 - x0) >= DRAG_PX * env.px;
    return {
      onMove(p) {
        x1 = p.x;
      },
      overlay: () => ({ marks: [], marquee: wide() ? line() : null }),
      onUp() {
        const b = line();
        env.editText({ ...draft, x: b.x, y: b.y, wrap: wide() ? b.w : null }, true);
      },
    };
  },
};

/** One history entry per edit session; an emptied mark is removed. */
export function commitText(m: TextMark, isNew: boolean, value: string) {
  const ids = new Set([m.id]);
  if (!value.trim()) {
    if (!isNew) removeMarks(ids);
  } else if (isNew) addMark({ ...m, text: value });
  else if (value !== m.text) commitDoc(mapMarks(currentDoc(), ids, (cur) => (cur.kind === "text" ? { ...cur, text: value } : cur)));
}
