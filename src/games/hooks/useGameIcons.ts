import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { setGameIcons, useGameIconsStore } from "@/lib/gameIconsStore";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { GameRecord } from "@/lib/gamesSettings";
import { GAME_ICONS_CHANGED } from "../lib/gameSetup";
import { loadSteamAssets } from "../lib/steamAssets";

/** Emitted by the backend when it caches an icon for a game that just ran (built-ins have none until then). */
const ICON_CACHED_EVENT = "game-icon-cached";

let repairAsked = false;

/** Games added from a store scan whose icon never saved get one more try each launch. */
function repairMissing(games: readonly GameRecord[], have: Record<string, string>): void {
  if (repairAsked) return;
  const missing = games.filter((g) => g.installKey && !have[g.id]).map((g) => ({ id: g.id, key: g.installKey }));
  if (!missing.length) return;
  repairAsked = true;
  invoke<number>("game_icons_repair", { games: missing }).catch((e) => console.error("game_icons_repair failed", e));
}

/** Steam's small square store icon stands in until the exe icon exists. */
async function withStoreIcons(games: readonly GameRecord[], icons: Record<string, string>) {
  const out = { ...icons };
  const steam = games.filter((g) => !out[g.id] && g.steamAppId != null);
  const found = await Promise.all(steam.map((g) => loadSteamAssets(g.steamAppId!)));
  steam.forEach((g, i) => {
    const icon = found[i]?.icon;
    if (icon) out[g.id] = icon;
  });
  return out;
}

/** Mounted once in the main shell: keeps the shared icon map in step with the saved games. */
export function useGameIconsSync(): void {
  // Keyed on what picks an icon, so play stats saving to a record do not reread every png.
  const key = useRuforgeStore((s) =>
    s.settings.games.map((g) => `${g.id}:${g.installKey ?? ""}:${g.steamAppId ?? ""}`).join("|"),
  );
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const games = useRuforgeStore.getState().settings.games;
      try {
        const exe = await invoke<Record<string, string>>("game_icons_get", { ids: games.map((g) => g.id) });
        repairMissing(games, exe);
        const icons = await withStoreIcons(games, exe);
        if (!cancelled) setGameIcons(icons);
      } catch (e) {
        console.error("game_icons_get failed", e);
      }
    };
    const reload = () => void load();
    reload();
    window.addEventListener(GAME_ICONS_CHANGED, reload);
    const unlisten = listen(ICON_CACHED_EVENT, reload);
    return () => {
      cancelled = true;
      window.removeEventListener(GAME_ICONS_CHANGED, reload);
      void unlisten.then((un) => un());
    };
  }, [key]);
}

/** Icons by game id: exe icons first, Steam store icons where none was saved. */
export function useGameIcons(): Record<string, string> {
  return useGameIconsStore((s) => s.icons);
}
