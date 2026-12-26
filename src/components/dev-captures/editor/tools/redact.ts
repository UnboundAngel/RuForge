import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";
import { glyphCursor } from "../cursors";
import { addMark, commitDoc, currentDoc, mapMarks, useEditorDoc } from "../doc/editorDocStore";
import { newMarkId, newSeed, REDACT_MODES, type Mark, type RedactMode } from "../doc/markTypes";
import { boxOf, DRAG_PX } from "./geom";
import type { Tool } from "./index";

/** Lives beside the doc store's style so the shared style shape stays ink-only. */
export const useRedactMode = keepAcrossHmr(import.meta.hot, () => create<{ mode: RedactMode }>(() => ({ mode: "solid" })));

/** Sets the mode for new boxes and switches the selected boxes as one entry. */
export function setRedactMode(mode: RedactMode) {
  useRedactMode.setState({ mode });
  const { selection } = useEditorDoc.getState();
  const doc = currentDoc();
  if (!doc.marks.some((m) => selection.has(m.id) && m.kind === "redact" && m.mode !== mode)) return;
  commitDoc(mapMarks(doc, selection, (m) => (m.kind === "redact" ? { ...m, mode } : m)));
}

export function cycleRedactMode() {
  const i = REDACT_MODES.indexOf(useRedactMode.getState().mode);
  setRedactMode(REDACT_MODES[(i + 1) % REDACT_MODES.length]);
}

/** Drag a box; it previews here and burns into the pixels on export. */
export const redactTool: Tool = {
  id: "redact",
  cursor: (color) => glyphCursor("redact", color),
  onDown(env, pt) {
    const { color, width, hand } = env.style;
    const base = { kind: "redact", id: newMarkId(), seed: newSeed(), color, width, hand, mode: useRedactMode.getState().mode } as const;
    const a = { x: pt.x, y: pt.y };
    const b = { ...a };
    const build = (): Mark => ({ ...base, ...boxOf(a.x, a.y, b.x, b.y) });
    const dragged = () => Math.hypot(b.x - a.x, b.y - a.y) >= DRAG_PX * env.px;
    return {
      onMove(p) {
        b.x = p.x;
        b.y = p.y;
      },
      frame(draw) {
        if (dragged()) draw(build(), true);
      },
      onUp() {
        if (dragged()) addMark(build());
      },
    };
  },
};
