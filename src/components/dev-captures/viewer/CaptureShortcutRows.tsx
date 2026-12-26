import { chordKeyLabels } from "@/lib/hotkeys";
import { FixedHotkeyKeys } from "../../settings/HotkeyBindingControl";
import { MOUSE_DOUBLE_CLICK, MOUSE_DRAG, MOUSE_SCROLL } from "../../settings/hotkeyMouseTokens";
import { SettingItem, SettingsSection } from "../../settings/settingsChrome";
import { EDITOR_SHORTCUT_ROWS } from "../editor/captureShortcutRows";
import { VIEWER_KEYMAP, VIEWER_TOOL_KEYS, type ViewerAction } from "./viewerKeymap";

const combos = (...actions: ViewerAction[]) => actions.flatMap((a) => VIEWER_KEYMAP[a].map(chordKeyLabels));

const ROWS = [
  {
    title: "Previous or next shot",
    description: "Also Shift+scroll, a sideways swipe, or a click beside the shot. The ends do not wrap.",
    keywords: "navigate arrows page up page down swipe",
    combos: [...combos("prev", "next"), ["Shift", MOUSE_SCROLL]],
  },
  { title: "First or last shot", description: "Jumps to the newest or the oldest.", combos: combos("first", "last") },
  {
    title: "Mark up",
    description: `Opens the markup editor. A tool key opens it too: ${VIEWER_TOOL_KEYS.map((c) => chordKeyLabels(c)[0]).join(", ")}.`,
    keywords: "annotate edit pencil",
    combos: combos("edit"),
  },
  { title: "Copy the image", description: "Copies the PNG, ready to paste.", combos: combos("copy") },
  { title: "Move to trash", description: "Undo sits in the toast that follows.", combos: combos("trash") },
  { title: "Play or pause a clip", description: "Clips loop muted until you unmute them.", combos: combos("play") },
  {
    title: "Zoom",
    description: "Zooms about the cursor up to 4x. Double-click flips between fit and actual size. Drag pans.",
    keywords: "zoom in actual size 1:1 fit pan",
    combos: [["Ctrl", MOUSE_SCROLL], [MOUSE_DOUBLE_CLICK], [MOUSE_DRAG], ...combos("fit", "actual")],
  },
  {
    title: "Drag the shot into another app",
    description: "Drag the image out of the viewer to drop the file in a chat, Discord or a folder.",
    keywords: "drag out share file",
    combos: [[MOUSE_DRAG]],
  },
  { title: "Close", description: "Closes the viewer and leaves Settings where it was.", combos: combos("close") },
];

type Row = { title: string; description: string; keywords?: string; combos: string[][] };

function Section({ title, keywords, rows }: { title: string; keywords: string; rows: Row[] }) {
  return (
    <SettingsSection title={title} keywords={keywords}>
      {rows.map((row) => (
        <SettingItem
          key={row.title}
          title={row.title}
          description={row.description}
          keywords={row.keywords}
          control={<FixedHotkeyKeys combos={row.combos} />}
        />
      ))}
    </SettingsSection>
  );
}

/** Settings > Shortcuts groups for the Bug screenshots viewer and its markup editor; the caller shows them only in dev with Debugging on. */
export function CaptureShortcutRows() {
  return (
    <>
      <Section title="Bug screenshots" keywords="keyboard shortcuts hotkeys screenshot capture viewer" rows={ROWS} />
      <Section
        title="Bug screenshot markup"
        keywords="keyboard shortcuts hotkeys screenshot capture markup annotate draw pen"
        rows={EDITOR_SHORTCUT_ROWS}
      />
    </>
  );
}
