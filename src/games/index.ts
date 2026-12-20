import { registerGamesHotkeyDefs } from "@/lib/hotkeys";
import { registerGamesNormalizer } from "@/lib/gamesSettings";
import { isLinuxPlatform } from "@/platformPaths";
import { GAMES_HOTKEY_DEFS } from "./hotkeys";
import { normalizeGames as normalizeGamesReal } from "./lib/games";

// The system-wide Games keys only drive the pinned glance and the overlay, which Linux builds stub,
// so Linux keeps Go to Games and drops the whole Shortcuts > Games group.
if (isLinuxPlatform()) {
  registerGamesHotkeyDefs(GAMES_HOTKEY_DEFS.filter((d) => d.group !== "games"));
} else {
  registerGamesHotkeyDefs(GAMES_HOTKEY_DEFS, {
    id: "games",
    label: "Games (system-wide)",
    keywords: "game glance pin guide overlay system-wide in-game",
  });
}
registerGamesNormalizer(normalizeGamesReal);

export { GamesView } from "./components/GamesView";
export { GlanceHost } from "./components/GlanceHost";
export { revealAllGames } from "./components/gamePageStore";
export { GamesTileArt } from "./slots/GamesTileArt";

export { useGamesAppShell } from "./shell/useGamesAppShell";
export { useAutoGhost as useMiniAutoGhost } from "./hooks/useAutoGhost";
export { useMiniArrange } from "./shell/useMiniArrange";
export { useMusicMiniArrange } from "./shell/useMusicMiniArrange";

export { RecommendedGamePlaylistsSlot } from "./slots/RecommendedGamePlaylistsSlot";
export type { RecommendedGamePlaylist } from "./slots/RecommendedGamePlaylistsSlot";
export { ExplorerGameScopePill } from "./slots/ExplorerGameScopePill";

export { GamesSettingsSection } from "./settings/GamesSettingsSection";
export { GamesShortcutsRows } from "./settings/GamesShortcutsRows";
export { GlanceAdblockSettingsSection } from "./settings/GlanceAdblockSettingsSection";

export {
  addPendingGameTag,
  takePendingGameTag,
} from "./lib/pendingGameTags";

export {
  GAMES_WINDOW_ROUTES,
  gamesWindowLabelFromDocument,
  renderGamesWindow,
} from "./shell/windowRoutes";

export { GAMES_HOTKEY_DEFS, type GamesHotkeyActionId } from "./hotkeys";
export { GAMES_RAIL_ITEM, type GamesRailItem } from "./rail";
export const GAMES_ENABLED = true;
export const GAMES_GO_HOTKEY_ID: string | null = "library.goGames";

export { normalizeGames, type GameRecord } from "@/lib/gamesSettings";
export { isBrowseTab } from "./lib/gamesRoute";
export { openGameTag } from "./shell/openGameTag";
