import type { ComponentType, ReactElement } from "react";
import GameOverlayApp from "../GameOverlayApp";
import GlancePopoutApp from "../GlancePopoutApp";
import LayoutEditorApp from "../LayoutEditorApp";
import { GAME_OVERLAY_QUERY, isGameOverlayDocument } from "../lib/gameOverlayEvents";
import { GLANCE_POPOUT_QUERY, isGlancePopoutDocument } from "../lib/glancePopoutEvents";
import { LAYOUT_EDITOR_QUERY, isLayoutEditorDocument } from "../lib/layoutEditorEvents";

export type GamesWindowRoute = {
  query: string;
  isDocument: () => boolean;
  App: ComponentType;
};

export const GAMES_WINDOW_ROUTES: readonly GamesWindowRoute[] = [
  {
    query: LAYOUT_EDITOR_QUERY,
    isDocument: isLayoutEditorDocument,
    App: LayoutEditorApp,
  },
  {
    query: GLANCE_POPOUT_QUERY,
    isDocument: isGlancePopoutDocument,
    App: GlancePopoutApp,
  },
  {
    query: GAME_OVERLAY_QUERY,
    isDocument: isGameOverlayDocument,
    App: GameOverlayApp,
  },
];

/** Label used by main.tsx before the generic getCurrentWindow().label fallback. */
export function gamesWindowLabelFromDocument(): string | null {
  for (const route of GAMES_WINDOW_ROUTES) {
    if (route.isDocument()) return route.query;
  }
  return null;
}

export function renderGamesWindow(label: string): ReactElement | null {
  const route = GAMES_WINDOW_ROUTES.find((r) => r.query === label);
  if (!route) return null;
  const App = route.App;
  return <App />;
}
