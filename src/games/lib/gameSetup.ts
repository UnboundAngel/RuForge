import { invoke } from "@tauri-apps/api/core";

/** Backend calls here scan disks and the shell; a stuck one must not freeze a dialog. */
export const SETUP_TIMEOUT_MS = 8000;

export const GAME_ICONS_CHANGED = "ruforge:game-icons-changed";

/** Resolves to `fallback` when `promise` rejects or takes longer than `ms`. */
export function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(fallback);
      },
    );
  });
}

/** Tells every icon hook to reload after an icon was saved or removed outside the backend's own event. */
export function invalidateGameIcons(): void {
  window.dispatchEvent(new Event(GAME_ICONS_CHANGED));
}

/** True when the icon was cached. A failed save drops the old icon so a stale one never shows. */
async function cacheGameIcon(id: string, exePath: string): Promise<boolean> {
  const saved = await withTimeout(
    invoke("game_icon_save", { id, exePath }).then(
      () => true,
      (e: unknown) => {
        console.error(`game icon for ${id} not saved`, e);
        return false;
      },
    ),
    SETUP_TIMEOUT_MS,
    false,
  );
  if (!saved) await withTimeout(invoke("game_icon_delete", { id }).then(() => true), SETUP_TIMEOUT_MS, false);
  return saved;
}

/**
 * Caches the icon and finds install folders for a picked program. A program from the installed
 * scan goes by its key, so Rust reads its own record instead of a path the page sends.
 */
export async function setupGameProgram(
  id: string,
  game: { name: string; steamAppId?: number },
  program: { path: string; installKey?: string },
): Promise<string[]> {
  if (program.installKey) {
    return withTimeout(
      invoke<string[]>("game_installed_adopt", { key: program.installKey, id }),
      SETUP_TIMEOUT_MS * 2,
      [],
    );
  }
  const [, folders] = await Promise.all([
    cacheGameIcon(id, program.path),
    resolveGameFolders(game.name, game.steamAppId, program.path),
  ]);
  return folders;
}

function resolveGameFolders(
  name: string,
  steamAppId: number | undefined,
  exePath: string,
): Promise<string[]> {
  return withTimeout(
    invoke<string[]>("game_install_resolve", { name, steamAppId: steamAppId ?? null, exePath }),
    SETUP_TIMEOUT_MS,
    [],
  );
}
