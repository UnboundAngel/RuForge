import { invoke } from "@tauri-apps/api/core";
import { isPathInside } from "@/lib/pathKey";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { exeFileName, squashName, type GameRecord } from "./games";
import { setupGameProgram, withTimeout } from "./gameSetup";

/** A game the Steam, Epic or GOG install records list, with the exe RuForge picked as its main one. */
export type InstalledGame = {
  key: string;
  name: string;
  steamAppId?: number | null;
  installDir: string;
  exePath: string;
};

// Walking every install folder takes a few seconds on big libraries, so one scan serves the whole launch.
const SCAN_TIMEOUT_MS = 30_000;
let scan: Promise<InstalledGame[]> | null = null;

export function loadInstalledGames(): Promise<InstalledGame[]> {
  scan ??= withTimeout(invoke<InstalledGame[]>("game_installed_list"), SCAN_TIMEOUT_MS, []).then((list) => {
    if (!list.length) scan = null;
    return list;
  });
  return scan;
}

/** The installed copy of the game on the add page: same Steam app, else the same name. */
export function findInstalledGame(
  list: readonly InstalledGame[],
  draft: { name: string; steamAppId?: number },
): InstalledGame | null {
  if (draft.steamAppId) {
    const bySteam = list.find((g) => g.steamAppId === draft.steamAppId);
    if (bySteam) return bySteam;
  }
  const name = squashName(draft.name);
  return name ? (list.find((g) => squashName(g.name) === name) ?? null) : null;
}

/** True when a saved game already covers this install, however it was added. */
export function installedGameKnown(games: readonly GameRecord[], game: InstalledGame): boolean {
  const exe = exeFileName(game.exePath).toLowerCase();
  return games.some(
    (g) =>
      g.installKey === game.key ||
      (game.steamAppId != null && g.steamAppId === game.steamAppId) ||
      (!g.titlePattern && exeFileName(g.exe).toLowerCase() === exe) ||
      (g.folders ?? []).some((f) => isPathInside(game.installDir, f) || isPathInside(f, game.installDir)),
  );
}

async function toRecord(game: InstalledGame): Promise<GameRecord> {
  const id = `user-${crypto.randomUUID()}`;
  const steamAppId = game.steamAppId ?? undefined;
  const folders = await setupGameProgram(id, { name: game.name, steamAppId }, {
    path: game.exePath,
    installKey: game.key,
  });
  return {
    id,
    name: game.name,
    exe: exeFileName(game.exePath),
    steamAppId,
    folders: folders.length ? folders : [game.installDir],
    installKey: game.key,
    enabled: true,
    autoGhost: true,
  };
}

let autoAddRan = false;

/** Once per launch: every installed game the user has not saved or removed joins the games list. */
export async function autoAddInstalledGames(): Promise<void> {
  const ready = () => {
    const { settings } = useRuforgeStore.getState();
    return settings.gameDetectionEnabled && settings.autoAddInstalledGames;
  };
  if (autoAddRan || !ready()) return;
  autoAddRan = true;
  const installed = await loadInstalledGames();
  const added: { game: InstalledGame; record: GameRecord }[] = [];
  for (const game of installed) {
    const { settings } = useRuforgeStore.getState();
    if (!ready()) break;
    if (settings.dismissedInstalledGames.includes(game.key)) continue;
    if (installedGameKnown([...settings.games, ...added.map((a) => a.record)], game)) continue;
    // One at a time: icon extraction and folder lookups each hit the disk.
    added.push({ game, record: await toRecord(game) });
  }
  // The user may have added one of these by hand while the icons were saving.
  const { settings, updateSetting } = useRuforgeStore.getState();
  const keep = ready();
  const fresh: GameRecord[] = [];
  for (const a of added) {
    if (keep && !installedGameKnown(settings.games, a.game)) fresh.push(a.record);
    else void invoke("game_icon_delete", { id: a.record.id }).catch(() => {});
  }
  if (fresh.length) await updateSetting("games", [...settings.games, ...fresh]);
}
