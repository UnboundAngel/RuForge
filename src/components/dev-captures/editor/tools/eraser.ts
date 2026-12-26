import { eraserCursor } from "../cursors";
import { getMark, removeMarks } from "../doc/editorDocStore";
import { hitAll } from "../hit/hitTest";
import { withAlpha } from "../liveLayer";
import type { Tool, ToolPoint } from "./index";

/** Half the 16 screen px ring the cursor shows. */
const RING_PX = 8;
const FADED = 0.25;

/** Marks the ring touches fade as it passes, a click erases the mark under it, and all land as one history entry on release. */
export const eraserTool: Tool = {
  id: "eraser",
  cursor: eraserCursor,
  onDown(env, pt) {
    const hits = new Set<string>();
    const r = RING_PX * env.px;
    let { x, y } = pt;
    let shown = 0;
    hitAll(env.grid, x, y, r, hits);
    // Fast swipes sample far apart; testing only the samples skipped thin strokes between them.
    const rub = (p: ToolPoint) => {
      const n = Math.ceil(Math.hypot(p.x - x, p.y - y) / r);
      for (let i = 1; i <= n; i++) hitAll(env.grid, x + ((p.x - x) * i) / n, y + ((p.y - y) * i) / n, r, hits);
      x = p.x;
      y = p.y;
    };
    return {
      onMove: rub,
      frame(draw) {
        if (hits.size !== shown) {
          shown = hits.size;
          env.hide(hits);
        }
        withAlpha(FADED, () => {
          for (const id of hits) {
            const m = getMark(id);
            if (m) draw(m);
          }
        });
      },
      onUp: () => removeMarks(hits),
    };
  },
};
