import {
  Circle,
  Crop,
  Eraser,
  Highlighter,
  ListOrdered,
  MousePointer2,
  MoveUpRight,
  Pen,
  Slash,
  Square,
  SquareDashed,
  Type,
  type IconType,
} from "@/components/icons/blade/icons";
import { formatChord, type HotkeyChord } from "@/lib/hotkeys";
import { COLOR_IDS, type ColorId } from "./doc/markTypes";
import { useEditorDoc, type EditorTool } from "./doc/editorDocStore";
import { cycleRedactMode } from "./tools/redact";

/** `again` runs when the tool's key is pressed while that tool is already active. */
export type ToolDef = { id: EditorTool; label: string; key: HotkeyChord; Icon: IconType; description: string; again?: () => void };

const tool = (id: EditorTool, label: string, key: string, Icon: IconType, description: string): ToolDef => ({
  id,
  label,
  key: `Key${key}`,
  Icon,
  description,
});

/** Toolbar order, which Settings > Shortcuts follows too. */
export const TOOLS: readonly ToolDef[] = [
  tool("select", "Select", "V", MousePointer2, "Click a mark to pick it, Shift+click to add more, drag to move them."),
  tool("pen", "Pen", "P", Pen, "Draws freehand; hold still to snap to a shape."),
  tool("highlight", "Highlighter", "H", Highlighter, "Paints see-through ink over text."),
  tool("arrow", "Arrow", "A", MoveUpRight, "Drag from the start to the tip. Shift snaps the angle."),
  tool("rect", "Rectangle", "R", Square, "Drag a box. Shift makes it square."),
  tool("ellipse", "Ellipse", "O", Circle, "Drag an ellipse. Shift makes it a circle."),
  tool("line", "Line", "L", Slash, "Drag a straight line. Shift snaps the angle."),
  tool("text", "Text", "T", Type, "Click to type a note; double-click one to edit it."),
  {
    ...tool("redact", "Redact", "B", SquareDashed, "Drag a box to hide what's under it for good. Press B again for Solid, Noise or Frosted."),
    again: cycleRedactMode,
  },
  tool("crop", "Crop", "C", Crop, "Drag the handles or a new box, past the image to add canvas. Shift keeps the shape. Enter applies, Esc puts the old crop back."),
  tool("eraser", "Eraser", "E", Eraser, "Drag over marks to remove them whole."),
  tool("step", "Step", "N", ListOrdered, "Click to drop the next number. Delete one and the rest renumber."),
];

export type EditorAction =
  | "undo"
  | "redo"
  | "save"
  | "saveCopy"
  | "delete"
  | "escape"
  | "widthDown"
  | "widthUp"
  | "fill"
  | "zoomIn"
  | "zoomOut"
  | "zoomFit"
  | "zoom100"
  | "applyCrop"
  | "pan"
  | "copy"
  | "copyImage"
  | "paste"
  | "duplicate"
  | "selectAll"
  | "nudge"
  | "nudgeFar";

export const EDITOR_KEYMAP: Record<EditorAction, readonly HotkeyChord[]> = {
  undo: ["Mod+KeyZ"],
  redo: ["Mod+Shift+KeyZ", "Mod+KeyY"],
  save: ["Mod+KeyS"],
  saveCopy: ["Mod+Shift+KeyS"],
  delete: ["Delete", "Backspace"],
  escape: ["Escape"],
  widthDown: ["BracketLeft"],
  widthUp: ["BracketRight"],
  fill: ["KeyF"],
  zoomIn: ["Mod+Equal"],
  zoomOut: ["Mod+Minus"],
  zoomFit: ["Mod+Digit0"],
  zoom100: ["Mod+Digit1"],
  applyCrop: ["Enter"],
  pan: ["Space"],
  copy: ["Mod+KeyC"],
  copyImage: ["Mod+Shift+KeyC"],
  paste: ["Mod+KeyV"],
  duplicate: ["Mod+KeyD"],
  selectAll: ["Mod+KeyA"],
  nudge: ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"],
  nudgeFar: ["Shift+ArrowLeft", "Shift+ArrowRight", "Shift+ArrowUp", "Shift+ArrowDown"],
};

export const COLOR_KEYS: readonly HotkeyChord[] = COLOR_IDS.map((_, i) => `Digit${i + 1}`);

export type EditorKey = { kind: "action"; action: EditorAction } | { kind: "tool"; tool: EditorTool } | { kind: "color"; color: ColorId };

/** Space is here so its repeats are swallowed while held, never pressing a focused toolbar button. */
const REPEATABLE = new Set<EditorAction>(["undo", "redo", "widthDown", "widthUp", "zoomIn", "zoomOut", "nudge", "nudgeFar", "pan"]);

const BY_CHORD = new Map<HotkeyChord, EditorKey>([
  ...Object.entries(EDITOR_KEYMAP).flatMap(([action, chords]) =>
    chords.map((c) => [c, { kind: "action", action: action as EditorAction }] as const),
  ),
  ...TOOLS.map((t) => [t.key, { kind: "tool", tool: t.id }] as const),
  ...COLOR_IDS.map((color, i) => [COLOR_KEYS[i]!, { kind: "color", color }] as const),
]);

/** The editor shell only switches tools on a tool key, so a tool's second press is handled here. */
export function editorKeyFor(chord: HotkeyChord, repeat: boolean): EditorKey | null {
  const hit = BY_CHORD.get(chord) ?? null;
  if (hit?.kind === "tool" && !repeat && useEditorDoc.getState().tool === hit.tool) TOOLS.find((t) => t.id === hit.tool)?.again?.();
  if (!hit || !repeat) return hit;
  return hit.kind === "action" && REPEATABLE.has(hit.action) ? hit : null;
}

export const toolForChord = (chord: HotkeyChord): EditorTool | null => TOOLS.find((t) => t.key === chord)?.id ?? null;

/** Keycap text for `data-tooltip-shortcut`. */
export const editorShortcut = (action: EditorAction) => formatChord(EDITOR_KEYMAP[action][0]!);
