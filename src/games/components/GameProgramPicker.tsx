import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open as openFileDialog } from "@tauri-apps/plugin-dialog";
import { FolderOpen, RefreshCw } from "@/components/icons/blade/icons";
import { exeFileName, gameExeTaken, squashName, type GameRecord } from "../lib/games";
import { cn } from "@/lib/utils";
import { mediaPathsMatch } from "@/lib/mediaPathMatch";
import { isLinuxPlatform } from "@/platformPaths";
import { findInstalledGame, loadInstalledGames } from "../lib/installedGames";
import { GameIconTile } from "../settings/GameIconTile";

export type GameProgram = {
  exe: string;
  title: string;
  path: string;
  icon: string | null;
  packageFamily?: string | null;
  installKey?: string;
};

const COLLAPSED_ROWS = 4;
const PICKER_LABEL = "text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-500";

/** `undefined` while the install scan runs, `null` when the game is not installed through a store. */
function useInstalledProgram(gameName: string, steamAppId: number | undefined): GameProgram | null | undefined {
  const [found, setFound] = useState<GameProgram | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    setFound(undefined);
    void loadInstalledGames().then(async (list) => {
      const game = findInstalledGame(list, { name: gameName, steamAppId });
      if (!live) return;
      if (!game) return setFound(null);
      const program = { exe: exeFileName(game.exePath), title: game.name, path: game.exePath, installKey: game.key };
      setFound({ ...program, icon: null });
      const icon = await invoke<string | null>("game_installed_icon", { key: game.key }).catch(() => null);
      if (live && icon) setFound((f) => (f?.installKey === game.key ? { ...f, icon } : f));
    });
    return () => {
      live = false;
    };
  }, [gameName, steamAppId]);
  return found;
}

/** Shipping builds hide behind names like `Palworld-Win64-Shipping.exe`, so the stem is cut at the first separator. */
function windowMatchesGame(w: GameProgram, game: string): boolean {
  const name = squashName(game);
  if (!name) return false;
  const title = squashName(w.title);
  const stem = squashName(exeFileName(w.exe).replace(/\.exe$/i, "").split(/[-_ .]/)[0] ?? "");
  return (
    title.includes(name) ||
    (title.length >= 5 && name.startsWith(title)) ||
    (stem.length >= 3 && name.startsWith(stem))
  );
}

/** The installed copy of `gameName`, running windows ranked for it, and a file picker for anything else. */
export function GameProgramPicker({
  gameName,
  steamAppId,
  games,
  picked,
  onPick,
}: {
  gameName: string;
  steamAppId?: number;
  games: readonly GameRecord[];
  picked: GameProgram | null;
  onPick: (p: GameProgram) => void;
}) {
  const installed = useInstalledProgram(gameName, steamAppId);
  const [windows, setWindows] = useState<GameProgram[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [browsed, setBrowsed] = useState<GameProgram | null>(null);

  const refresh = async () => {
    setLoading(true);
    try {
      setWindows(await invoke<GameProgram[]>("game_detect_list_windows"));
    } catch (e) {
      console.error("game_detect_list_windows failed", e);
      setWindows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const ranked = useMemo(() => {
    if (!windows) return [];
    const others = installed ? windows.filter((w) => !mediaPathsMatch(w.path, installed.path)) : windows;
    const rank = (w: GameProgram) => (gameExeTaken(games, w.exe) ? 2 : windowMatchesGame(w, gameName) ? 0 : 1);
    return others.map((w) => ({ w, match: rank(w) === 0 })).sort((a, b) => rank(a.w) - rank(b.w));
  }, [windows, installed, games, gameName]);

  const [showAll, setShowAll] = useState(false);
  const pickedIndex = ranked.findIndex(({ w }) => picked?.exe === w.exe);
  const visibleCount = showAll ? ranked.length : Math.max(COLLAPSED_ROWS, pickedIndex + 1);
  const shown = ranked.slice(0, visibleCount);
  const hidden = ranked.length - shown.length;

  // The installed copy wins over a running match: it carries the store key, so removing it later sticks.
  useEffect(() => {
    if (picked || installed === undefined) return;
    if (installed && !gameExeTaken(games, installed.exe)) return onPick(installed);
    const first = ranked[0];
    if (first?.match) onPick(first.w);
  }, [installed, ranked, games, picked, onPick]);
  const installedActive = installed != null && picked?.installKey === installed.installKey;

  const browse = async () => {
    const path = await openFileDialog({
      multiple: false,
      directory: false,
      // Linux programs carry no extension, so a filter would hide every native game.
      filters: isLinuxPlatform() ? undefined : [{ name: "Programs", extensions: ["exe"] }],
    }).catch(() => null);
    if (typeof path !== "string") return;
    const p: GameProgram = { exe: exeFileName(path), title: gameName, path, icon: null };
    setBrowsed(p);
    onPick(p);
  };

  return (
    <div className="space-y-2">
      {installed ? (
        <div className="space-y-1 pb-2">
          <p className={PICKER_LABEL}>On this PC</p>
          <ProgramRow
            p={installed}
            active={installedActive}
            taken={gameExeTaken(games, installed.exe)}
            badge="Installed"
            onPick={() => onPick(installed)}
          />
        </div>
      ) : null}
      <div className="flex items-center justify-between">
        <p className={PICKER_LABEL}>Running now</p>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading}
          data-tooltip="Refresh"
          aria-label="Refresh running windows"
          className="rounded-lg p-1 text-stone-500 transition-colors hover:text-stone-200 disabled:opacity-40"
        >
          <RefreshCw size={13} className={loading ? "animate-spin" : undefined} />
        </button>
      </div>
      <div className="space-y-1">
        {browsed ? (
          <ProgramRow
            p={browsed}
            active={picked === browsed}
            taken={gameExeTaken(games, browsed.exe)}
            badge="Chosen file"
            onPick={() => onPick(browsed)}
          />
        ) : null}
        {windows == null ? (
          <p className="px-2 py-4 text-center text-[12px] text-stone-500">Looking for windows...</p>
        ) : ranked.length === 0 && !browsed ? (
          <p className="px-2 py-4 text-center text-[12px] text-stone-500">No other app windows are open.</p>
        ) : (
          shown.map(({ w, match }) => (
            <ProgramRow
              key={w.exe}
              p={w}
              active={picked !== browsed && !installedActive && picked?.exe === w.exe}
              taken={gameExeTaken(games, w.exe)}
              badge={match ? "Match" : undefined}
              onPick={() => onPick(w)}
            />
          ))
        )}
        {hidden > 0 ? (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="w-full rounded-xl px-2 py-1.5 text-left text-[11px] font-semibold text-stone-500 transition-colors hover:bg-white/5 hover:text-stone-200"
          >
            Show {hidden} more
          </button>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => void browse()}
        className="flex items-center gap-2 rounded-lg px-1 py-1 text-[12px] font-semibold text-stone-400 transition-colors hover:text-stone-100"
      >
        <FolderOpen size={14} />
        {isLinuxPlatform() ? "Not running? Choose its program" : "Not running? Choose its .exe"}
      </button>
    </div>
  );
}

function ProgramRow({
  p,
  active,
  taken,
  badge,
  onPick,
}: {
  p: GameProgram;
  active: boolean;
  taken: boolean;
  badge?: string;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={taken}
      onClick={onPick}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors",
        active ? "bg-[color:var(--accent)] text-[color:var(--rf-on-accent)]" : "text-stone-200 hover:bg-white/5",
        taken && "cursor-default opacity-40 hover:bg-transparent",
      )}
    >
      <GameIconTile src={p.icon} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12px] font-semibold">{p.title}</span>
        <span className={cn("block truncate text-[10px]", active ? "opacity-70" : "text-stone-500")}>{p.exe}</span>
      </span>
      {taken || badge ? (
        <span
          className={cn(
            "shrink-0 text-[9px] font-black uppercase tracking-widest",
            !taken && !active && "text-[color:var(--accent)]",
          )}
        >
          {taken ? "Added" : badge}
        </span>
      ) : null}
    </button>
  );
}
