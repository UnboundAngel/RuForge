import type { EditorTool, MarkStyle } from "../doc/editorDocStore";
import type { Box, ColorId, Mark } from "../doc/markTypes";
import type { MarkGrid } from "../hit/gridIndex";
import type { TextMark } from "../render/textLayout";
import { cropTool } from "./crop";
import { eraserTool } from "./eraser";
import { highlightTool, penTool } from "./ink";
import { redactTool } from "./redact";
import { selectTool } from "./select";
import { arrowTool, ellipseTool, lineTool, rectTool } from "./shapes";
import { stepTool } from "./step";
import { textTool } from "./text";

/** The pipeline reuses one of these for every event; tools copy what they keep. Image px. */
export type ToolPoint = { x: number; y: number; p: number; shift: boolean; alt: boolean; taps: number; pen: boolean };

export type ToolEnv = {
  u: number;
  /** Image size in px. */
  nat: { w: number; h: number };
  /** Image px per screen px, for slop and handle sizes given in screen px. */
  px: number;
  /** Hover and click slop in image px. */
  slop: number;
  grid: MarkGrid;
  style: MarkStyle;
  /** Leaves these marks off the committed canvas while the gesture draws them live. */
  hide(ids: ReadonlySet<string>): void;
  editText(m: TextMark, isNew: boolean): void;
};

/** `dx`/`dy` offset a mark without rebuilding it, so a moved pen stroke reuses its cached path. */
export type DrawLive = (m: Mark, live?: boolean, dx?: number, dy?: number) => void;
export type OverlayState = { marks: readonly Mark[]; marquee?: Box | null; dx?: number; dy?: number };

export type Gesture = {
  /** Per coalesced point: store numbers only, build marks in `frame`. */
  onMove(pt: ToolPoint): void;
  /** Once per animation frame. `pred` holds predicted x, y, pressure triples. */
  frame?(draw: DrawLive, pred: readonly number[]): void;
  /** Replaces the store selection in the overlay while the gesture runs. */
  overlay?(): OverlayState;
  onUp(): void;
};

export type Tool = {
  id: EditorTool;
  cursor(color: ColorId): string;
  /** Pointer down; null when the press needs no drag (a click that already did its job). */
  onDown(env: ToolEnv, pt: ToolPoint): Gesture | null;
  /** Cursor over the stage with no button down, when it depends on what is under the pointer. */
  hover?(env: ToolEnv, pt: ToolPoint): string;
};

export const TOOLS: Record<EditorTool, Tool> = {
  select: selectTool,
  pen: penTool,
  highlight: highlightTool,
  eraser: eraserTool,
  line: lineTool,
  arrow: arrowTool,
  rect: rectTool,
  ellipse: ellipseTool,
  text: textTool,
  step: stepTool,
  redact: redactTool,
  crop: cropTool,
};
