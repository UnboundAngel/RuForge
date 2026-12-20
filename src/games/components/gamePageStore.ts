import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";
import type { GameTab } from "../lib/gamesRoute";

export type GameDraft = { name: string; steamAppId?: number; xboxProductId?: string };

export type GamePageTarget = { kind: "game"; id: string } | { kind: "add"; draft: GameDraft };

/**
 * The open page inside the Games view. The title bar strip renders `tab` the way it renders creator
 * tabs, so the page owns no second tab row. `videoCount` is published by the page for the strip.
 */
export const useGamePage = keepAcrossHmr(import.meta.hot, () => create<{
  page: GamePageTarget | null;
  tab: GameTab;
  videoCount: number;
  /** Bumped on every open so the page scroller resets even when the same game is reopened. */
  nonce: number;
  /** Set from outside the view; games home scrolls to All games once it is on screen, then clears it. */
  revealAllGames: boolean;
}>(() => ({ page: null, tab: "overview", videoCount: 0, nonce: 0, revealAllGames: false })));

export function revealAllGames(): void {
  closeGamePage();
  useGamePage.setState({ revealAllGames: true });
}

export function openGamePage(id: string, tab: GameTab = "overview"): void {
  const s = useGamePage.getState();
  if (s.page?.kind === "game" && s.page.id === id) {
    if (s.tab !== tab) useGamePage.setState({ tab });
    return;
  }
  useGamePage.setState({ page: { kind: "game", id }, tab, videoCount: 0, nonce: s.nonce + 1 });
}

export function openAddGamePage(draft: GameDraft): void {
  const s = useGamePage.getState();
  useGamePage.setState({ page: { kind: "add", draft }, tab: "overview", videoCount: 0, nonce: s.nonce + 1 });
}

/** After an add page saves its game, it becomes that game's page without a scroll reset. */
export function promoteAddedGame(id: string): void {
  useGamePage.setState({ page: { kind: "game", id }, tab: "overview" });
}

export function closeGamePage(): void {
  if (useGamePage.getState().page) useGamePage.setState({ page: null, videoCount: 0 });
}

export function setGameTab(tab: GameTab): void {
  useGamePage.setState({ tab });
}

export function publishGameVideoCount(count: number): void {
  if (useGamePage.getState().videoCount !== count) useGamePage.setState({ videoCount: count });
}
