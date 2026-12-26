import { glyphCursor } from "../cursors";
import { addMark } from "../doc/editorDocStore";
import { newMarkId, newSeed } from "../doc/markTypes";
import type { Tool } from "./index";

/** Click drops the next number; the number is derived at paint time, so it is not part of the mark. */
export const stepTool: Tool = {
  id: "step",
  cursor: (color) => glyphCursor("step", color),
  onDown(env, pt) {
    const { color, width, hand } = env.style;
    addMark({ kind: "step", id: newMarkId(), seed: newSeed(), color, width, hand, x: pt.x, y: pt.y });
    return null;
  },
};
