import { chordKeyLabels } from "@/lib/hotkeys";
import { MOUSE_DRAG, MOUSE_SCROLL } from "../../settings/hotkeyMouseTokens";
import { COLOR_KEYS, EDITOR_KEYMAP, TOOLS, type EditorAction } from "./keymap";

const combos = (...actions: EditorAction[]) => actions.flatMap((a) => EDITOR_KEYMAP[a].map(chordKeyLabels));

/** Settings > Shortcuts rows for the markup editor, read from the keymap so they never drift. */
export const EDITOR_SHORTCUT_ROWS = [
  ...TOOLS.map((t) => ({ title: t.label, description: t.description, keywords: "tool", combos: [chordKeyLabels(t.key)] })),
  { title: "Undo", description: "Steps back one mark or change.", combos: combos("undo") },
  { title: "Redo", description: "Brings back what Undo took.", combos: combos("redo") },
  { title: "Save", description: "Burns the marks into the shot; reopen it to keep editing them.", combos: combos("save") },
  { title: "Save as a copy", description: "Saves a marked copy next to the shot and leaves the shot as it was.", combos: combos("saveCopy") },
  { title: "Delete the selected marks", description: "Select them first with Select (V).", combos: combos("delete") },
  { title: "Select all marks", description: "Switches to Select so you can drag them all at once.", combos: combos("selectAll") },
  { title: "Copy", description: "Copies the selected marks. With nothing selected, copies the shot with its marks.", combos: combos("copy") },
  { title: "Copy the image", description: "Copies the shot with its marks drawn in, even with marks selected.", combos: combos("copyImage") },
  {
    title: "Paste marks",
    description: "Each paste lands a little further down and right. Marks copied on another shot paste here too.",
    combos: combos("paste"),
  },
  { title: "Duplicate", description: "Copies the selected marks a little down and right.", keywords: "clone", combos: combos("duplicate") },
  {
    title: "Nudge the selected marks",
    description: "One pixel per press. With nothing selected, Left and Right go to the previous or next shot.",
    keywords: "move arrows",
    combos: combos("nudge"),
  },
  { title: "Nudge them further", description: "Ten pixels per press.", keywords: "move arrows shift", combos: combos("nudgeFar") },
  {
    title: "Ink color",
    description: "Picks a color in the order the style menu shows them.",
    keywords: "colour red",
    combos: [COLOR_KEYS[0]!, COLOR_KEYS[COLOR_KEYS.length - 1]!].map(chordKeyLabels),
  },
  { title: "Thinner or thicker ink", description: "Steps through the four widths.", keywords: "width size", combos: combos("widthDown", "widthUp") },
  { title: "Fill shapes", description: "Rectangles and ellipses get a see-through fill; text gets a solid pill.", combos: combos("fill") },
  {
    title: "Zoom",
    description: "Zooms about the cursor up to 4x actual size, or steps in and out. Ctrl+0 fits the shot, Ctrl+1 shows it 1:1.",
    keywords: "zoom in out actual size fit",
    combos: [["Ctrl", MOUSE_SCROLL], ...combos("zoomIn", "zoomOut", "zoomFit", "zoom100")],
  },
  {
    title: "Pan",
    description: "Hold Space and drag, or drag with the middle mouse button, to move around a zoomed shot.",
    keywords: "move hand scroll",
    combos: [[...combos("pan")[0]!, MOUSE_DRAG]],
  },
  { title: "Apply the crop", description: "Keeps the crop drawn with Crop (C) as one undo step.", keywords: "crop confirm", combos: combos("applyCrop") },
  {
    title: "Back out",
    description: "Cancels the stroke in progress, then clears the selection, then leaves markup. Unsaved marks ask first.",
    keywords: "escape close leave discard",
    combos: combos("escape"),
  },
];
