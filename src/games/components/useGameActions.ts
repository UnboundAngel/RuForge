import { useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { askConfirm } from "@/components/confirmApi";
import type { GameRecord, PinnedResource } from "../lib/games";
import { syncGlancePopoutPin } from "../lib/glancePopoutHost";
import { installedGameKnown, loadInstalledGames } from "../lib/installedGames";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { closeGamePage, promoteAddedGame, useGamePage } from "./gamePageStore";

const currentGames = () => useRuforgeStore.getState().settings.games;

/** Otherwise the next launch would add a removed game straight back from its install. */
async function dismissInstalledCopies(game: GameRecord): Promise<void> {
  const installed = await loadInstalledGames();
  const keys = installed.filter((ig) => installedGameKnown([game], ig)).map((ig) => ig.key);
  if (game.installKey) keys.push(game.installKey);
  const { settings, updateSetting } = useRuforgeStore.getState();
  const next = [...new Set([...settings.dismissedInstalledGames, ...keys])];
  if (next.length !== settings.dismissedInstalledGames.length) await updateSetting("dismissedInstalledGames", next);
}

/** Game library writes shared by the game page and Settings > Games. */
export function useGameActions() {
  const updateSetting = useRuforgeStore((s) => s.updateSetting);

  const updateGame = useCallback(
    (id: string, patch: Partial<GameRecord>) => {
      void updateSetting(
        "games",
        currentGames().map((g) => (g.id === id ? { ...g, ...patch } : g)),
      );
    },
    [updateSetting],
  );

  /** One pin per game; pass null to clear. Non-https URLs are ignored. */
  const setPinnedResource = useCallback(
    (gameId: string, resource: PinnedResource | null) => {
      void updateSetting(
        "games",
        currentGames().map((g) => {
          if (g.id !== gameId) return g;
          if (resource == null) {
            if (g.pinnedResource == null) return g;
            const { pinnedResource: _drop, ...rest } = g;
            return rest;
          }
          if (!resource.url.startsWith("https://")) return g;
          return { ...g, pinnedResource: { url: resource.url, name: resource.name } };
        }),
      );
      void syncGlancePopoutPin(
        gameId,
        resource && resource.url.startsWith("https://")
          ? { url: resource.url, name: resource.name }
          : null,
      );
    },
    [updateSetting],
  );

  const removeGame = useCallback(
    (game: GameRecord) => {
      void askConfirm({
        title: "Remove game",
        message: `${game.name} will no longer be detected, and its saved mini player layout is deleted.`,
        confirmLabel: "Remove",
      }).then((ok) => {
        if (!ok) return;
        const page = useGamePage.getState().page;
        if (page?.kind === "game" && page.id === game.id) closeGamePage();
        void updateSetting(
          "games",
          currentGames().filter((g) => g.id !== game.id),
        );
        void dismissInstalledCopies(game);
        void invoke("game_icon_delete", { id: game.id }).catch(() => {});
      });
    },
    [updateSetting],
  );

  const addGame = useCallback(
    (game: GameRecord) => {
      void updateSetting("games", [...currentGames(), game]);
      promoteAddedGame(game.id);
    },
    [updateSetting],
  );

  return { updateGame, setPinnedResource, removeGame, addGame };
}
