import { penCursor } from "../cursors";
import { addMark, replaceStroke } from "../doc/editorDocStore";
import { newMarkId, newSeed, type InkPoint } from "../doc/markTypes";
import { hitTop } from "../hit/hitTest";
import { holdSnap } from "../snap/holdSnap";
import type { InkMark } from "../snap/shapeMark";
import { snapAngle } from "./geom";
import type { Tool } from "./index";

type InkKind = InkMark["kind"];

function inkTool(kind: InkKind): Tool {
  return {
    id: kind,
    cursor: penCursor,
    onDown(env, pt) {
      const { color, width, hand } = env.style;
      const pts: InkPoint[] = [[pt.x, pt.y, pt.p]];
      const base = { id: newMarkId(), seed: newSeed(), color, width, hand, pts };
      const mark: InkMark = kind === "pen" ? { ...base, kind, sim: !pt.pen } : { ...base, kind };
      const snap = holdSnap(env, mark);
      return {
        onMove(p) {
          if (snap.move(p)) return;
          if (kind === "highlight" && p.shift) {
            const s = snapAngle({ x: pts[0][0], y: pts[0][1] }, p);
            pts.length = 1;
            pts.push([s.x, s.y, p.p]);
            return;
          }
          const last = pts[pts.length - 1];
          if (last[0] !== p.x || last[1] !== p.y) pts.push([p.x, p.y, p.p]);
        },
        // Predicted points ride along for this frame only, so ink reaches the pen tip without lag.
        frame(draw, pred) {
          snap.frame(draw, () => {
            const n = pts.length;
            if (kind === "pen") for (let i = 0; i < pred.length; i += 3) pts.push([pred[i], pred[i + 1], pred[i + 2]]);
            draw(mark, true);
            pts.length = n;
          });
        },
        onUp() {
          const shape = snap.end();
          // A lone dot on a text mark is the first half of a double-click that opens it.
          if (pts.length === 1 && hitTop(env.grid, pts[0][0], pts[0][1], env.slop)?.kind === "text") return;
          addMark(mark);
          // The freehand stroke lands first, so one undo returns it.
          if (shape) replaceStroke(mark.id, shape.mark, shape.drop);
        },
      };
    },
  };
}

export const penTool = inkTool("pen");
export const highlightTool = inkTool("highlight");
