import type { GameLayout } from "./games";

export const LAYOUT_EDITOR_QUERY = "layout-editor";
export const LAYOUT_EDITOR_FINISHED_EVENT = "layout-editor-finished";

export type LayoutEditorSession = {
  gameId: string;
  gameName: string;
  layout: GameLayout;
  accent?: string;
};

export type LayoutEditorResult = {
  gameId: string;
  layout: GameLayout | null;
};

export function isLayoutEditorDocument(): boolean {
  return new URLSearchParams(window.location.search).get("rfWindow") === LAYOUT_EDITOR_QUERY;
}
