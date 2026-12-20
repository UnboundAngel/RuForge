/** Same shape as core HotkeyChord; kept local so this leaf does not import `@/lib/hotkeys`. */
type HotkeyChord = string;

export type GamesHotkeyActionId =
  | "library.goGames"
  | "games.openPinnedGlance"
  | "overlay.toggle";

export type GamesHotkeyAction = {
  id: GamesHotkeyActionId;
  label: string;
  description: string;
  group: "library" | "games";
  scope: "library" | "system";
  defaults: readonly HotkeyChord[];
};

/** Games shortcuts; core merges these into HOTKEY_ACTIONS. */
export const GAMES_HOTKEY_DEFS: readonly GamesHotkeyAction[] = [
  {
    id: "library.goGames",
    label: "Go to Games",
    description: "Opens your games, their videos and guides.",
    group: "library",
    scope: "library",
    defaults: ["Alt+Digit3"],
  },
  {
    id: "games.openPinnedGlance",
    label: "Open pinned glance",
    description:
      "Opens or closes the guide you pinned for the game in front. Works while the game has focus. Shows over borderless and windowed games, not exclusive fullscreen. When the pop-out is ghosted, the first press un-ghosts it and the second closes it.",
    group: "games",
    scope: "system",
    defaults: ["Mod+Alt+KeyP"],
  },
  {
    id: "overlay.toggle",
    label: "In-game overlay",
    description:
      "Shows or hides the RuForge overlay over whatever app is in front. Works everywhere except while RuForge's main window is focused, and does nothing over exclusive fullscreen. Default avoids Backquote so typing ~ stays intact.",
    group: "games",
    scope: "system",
    defaults: ["Mod+Alt+KeyO"],
  },
];

const DEFAULTS = new Map(GAMES_HOTKEY_DEFS.map((a) => [a.id, a.defaults]));

/** Resolve a Games binding without importing the core hotkeys module (avoids a cycle with `@games`). */
export function resolveGamesBinding(
  id: GamesHotkeyActionId,
  overrides: Partial<Record<string, HotkeyChord[]>> | undefined,
): readonly HotkeyChord[] {
  return overrides?.[id] ?? DEFAULTS.get(id) ?? [];
}
