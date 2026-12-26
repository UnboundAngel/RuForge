import { formatChord, type HotkeyChord } from "@/lib/hotkeys";
import { TOOLS } from "../editor/keymap";

export type ViewerAction =
  | "prev"
  | "next"
  | "first"
  | "last"
  | "close"
  | "edit"
  | "copy"
  | "trash"
  | "play"
  | "fit"
  | "actual";

/** Single source for the viewer's key handling, its tooltips and its Settings > Shortcuts rows. */
export const VIEWER_KEYMAP: Record<ViewerAction, readonly HotkeyChord[]> = {
  prev: ["ArrowLeft", "PageUp"],
  next: ["ArrowRight", "PageDown"],
  first: ["Home"],
  last: ["End"],
  close: ["Escape"],
  edit: ["Enter"],
  copy: ["Mod+KeyC"],
  trash: ["Delete"],
  play: ["Space"],
  fit: ["Mod+Digit0"],
  actual: ["Mod+Digit1"],
};

/** Markup tool keys; in view mode any of them opens the editor with that tool. */
export const VIEWER_TOOL_KEYS: readonly HotkeyChord[] = TOOLS.map((t) => t.key);

const REPEATABLE = new Set<ViewerAction>(["prev", "next"]);

const BY_CHORD = new Map<HotkeyChord, ViewerAction>([
  ...Object.entries(VIEWER_KEYMAP).flatMap(([action, chords]) =>
    chords.map((c) => [c, action as ViewerAction] as const),
  ),
  ...VIEWER_TOOL_KEYS.map((c) => [c, "edit"] as const),
]);

export function viewerActionFor(chord: HotkeyChord, repeat: boolean): ViewerAction | null {
  const action = BY_CHORD.get(chord) ?? null;
  return action && repeat && !REPEATABLE.has(action) ? null : action;
}

/** Keycap text for `data-tooltip-shortcut`. */
export function viewerShortcut(action: ViewerAction): string {
  return formatChord(VIEWER_KEYMAP[action][0]!);
}
