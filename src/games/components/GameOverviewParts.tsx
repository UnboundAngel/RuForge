import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { RotateCcw, Trash2 } from "@/components/icons/blade/icons";
import { gameExeTaken, isBuiltinGame, type GameCorner, type GameRecord } from "../lib/games";
import { invalidateGameIcons, setupGameProgram } from "../lib/gameSetup";
import type { GameDetails, StoreRef } from "../lib/gameInfo";
import { listenLayoutEditorResult, openGameLayoutEditor } from "../lib/layoutEditorHost";
import { Switch } from "@/components/ui/Switch";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { GameProgramPicker, type GameProgram } from "./GameProgramPicker";
import type { GameDraft } from "./gamePageStore";

const CORNER_LABELS: Record<GameCorner, string> = {
  tl: "Top left",
  tr: "Top right",
  bl: "Bottom left",
  br: "Bottom right",
};

export function About({
  details,
  loading,
  failed,
  store,
}: {
  details: GameDetails | null;
  loading: boolean;
  failed: boolean;
  store: StoreRef;
}) {
  if (loading) {
    return (
      <div className="space-y-2">
        <div className="h-3.5 w-full animate-pulse rounded-full bg-[color:var(--rf-field)]" />
        <div className="h-3.5 w-11/12 animate-pulse rounded-full bg-[color:var(--rf-field)]" />
        <div className="h-3.5 w-2/3 animate-pulse rounded-full bg-[color:var(--rf-field)]" />
      </div>
    );
  }
  if (!details) {
    return (
      <p className="text-[13px] leading-relaxed text-stone-500">
        {(store.steamAppId != null || store.xboxProductId) && failed
          ? "Couldn't load this game's store page. It still works the same in RuForge."
          : "Added by name, so there's no store page to show."}
      </p>
    );
  }
  return (
    <section className="space-y-3">
      <h2 className="text-[17px] font-bold tracking-tight text-stone-50 @7xl/gp:text-[19px]">About</h2>
      <p className="max-w-[72ch] text-[14px] leading-relaxed text-stone-300 @7xl/gp:text-[15px]">{details.description}</p>
      {details.features.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {details.features.map((f) => (
            <span
              key={f}
              className="rounded-full bg-[color:var(--rf-field)] px-2.5 py-1 text-[11px] font-semibold text-stone-400"
            >
              {f}
            </span>
          ))}
        </div>
      ) : null}
    </section>
  );
}

export function Card({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[18px] bg-[color:var(--rf-well-raised)] p-4 @7xl/gp:rounded-[20px] @7xl/gp:p-5">
      <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-500 @7xl/gp:mb-4 @7xl/gp:text-[11px]">
        {label}
      </p>
      {children}
    </section>
  );
}

const compactCount = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 text-[12px] @7xl/gp:text-[13px]">
      <span className="shrink-0 text-stone-500">{label}</span>
      <span className="min-w-0 text-right font-medium text-stone-200">{value}</span>
    </div>
  );
}

export function DetailsCard({ details, loading }: { details: GameDetails | null; loading: boolean }) {
  if (loading) {
    return (
      <Card label="Details">
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-3 animate-pulse rounded-full bg-[color:var(--rf-field)]" />
          ))}
        </div>
      </Card>
    );
  }
  if (!details) return null;
  const rows: [string, string][] = [];
  if (details.genres.length) rows.push(["Genres", details.genres.slice(0, 3).join(", ")]);
  if (details.developers.length) rows.push(["Developer", details.developers.join(", ")]);
  if (details.publishers.length) rows.push(["Publisher", details.publishers.join(", ")]);
  if (details.releaseDate) rows.push(["Release date", details.releaseDate]);
  if (details.platforms.length) rows.push(["Platforms", details.platforms.join(", ")]);
  if (details.metacritic != null) rows.push(["Metacritic", String(details.metacritic)]);
  if (details.recommendations != null) rows.push(["Steam reviews", details.recommendations.toLocaleString()]);
  if (details.rating != null) {
    const count = details.ratingCount != null ? ` (${compactCount.format(details.ratingCount)})` : "";
    rows.push(["Store rating", `${details.rating.toFixed(1)} of 5${count}`]);
  }
  const source = details.steamAppId != null ? "Steam" : details.xboxProductId ? "the Microsoft Store" : null;
  return (
    <Card label="Details">
      <div className="space-y-2.5">
        {rows.map(([label, value]) => (
          <DetailRow key={label} label={label} value={value} />
        ))}
      </div>
      {source ? <p className="mt-4 text-[10px] text-stone-600">Game info from {source}</p> : null}
    </Card>
  );
}

function SwitchRow({
  label,
  hint,
  checked,
  muted,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  muted?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[13px] font-semibold text-stone-100 @7xl/gp:text-[14px]">{label}</p>
        <p className="text-[11px] leading-snug text-stone-500 @7xl/gp:text-[12px]">{hint}</p>
      </div>
      <Switch size="sm" checked={checked} muted={muted} onChange={onChange} label={label} />
    </div>
  );
}

function useMounted() {
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return mounted;
}

export function GameControls({
  game,
  games,
  detectionOn,
  onUpdate,
  onRemove,
}: {
  game: GameRecord;
  games: readonly GameRecord[];
  detectionOn: boolean;
  onUpdate: (patch: Partial<GameRecord>) => void;
  onRemove: () => void;
}) {
  const builtin = isBuiltinGame(game.id);
  const live = detectionOn && game.enabled;
  const [changing, setChanging] = useState(false);
  const [picked, setPicked] = useState<GameProgram | null>(null);
  const [saving, setSaving] = useState(false);
  const others = games.filter((g) => g.id !== game.id);
  const layout = game.layout;
  const miniGhostOpacity = useRuforgeStore((s) => s.settings.miniGhostOpacity);
  const accent = useRuforgeStore((s) => s.settings.accentColor);
  const mounted = useMounted();

  useEffect(() => {
    const unlisten = listenLayoutEditorResult((result) => {
      if (result.gameId !== game.id || !result.layout) return;
      onUpdate({ layout: result.layout });
    });
    return () => void unlisten.then((un) => un());
  }, [game.id, onUpdate]);

  const saveProgram = async () => {
    if (!picked || saving || gameExeTaken(others, picked.exe)) return;
    setSaving(true);
    // The old install folders and package belong to the old program, so they are replaced, not kept.
    const folders = await setupGameProgram(game.id, game, picked);
    if (!mounted.current) return;
    onUpdate({
      exe: picked.exe,
      folders: folders.length ? folders : undefined,
      packageFamily: picked.packageFamily ?? undefined,
      installKey: picked.installKey ?? game.installKey,
    });
    invalidateGameIcons();
    setSaving(false);
    setChanging(false);
    setPicked(null);
  };

  return (
    <Card label="In RuForge">
      <div className="space-y-4">
        {!detectionOn ? (
          <p className="text-[11px] leading-snug text-stone-500 @7xl/gp:text-[12px]">
            Game detection is off, so nothing here runs until you turn it back on.
          </p>
        ) : null}
        <SwitchRow
          label="Detect"
          hint="Watch for this game taking focus."
          checked={game.enabled}
          muted={!detectionOn}
          onChange={(on) => onUpdate({ enabled: on })}
        />
        <SwitchRow
          label="Auto-ghost"
          hint="Ghost the mini player while you play."
          checked={game.autoGhost}
          muted={!live}
          onChange={(on) => onUpdate({ autoGhost: on })}
        />
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[13px] font-semibold text-stone-100 @7xl/gp:text-[14px]">Program</p>
            {!builtin ? (
              <button
                type="button"
                onClick={() => {
                  setChanging((c) => !c);
                  setPicked(null);
                }}
                className="text-[11px] font-semibold text-stone-400 transition-colors hover:text-stone-100"
              >
                {changing ? "Cancel" : "Change"}
              </button>
            ) : null}
          </div>
          <p className="truncate text-[11px] text-stone-500">
            {game.titlePattern ? `${game.exe}, window "${game.titlePattern.replace(/^\^|\$$/g, "")}"` : game.exe}
          </p>
          {changing ? (
            <div className="space-y-3 pt-2">
              <GameProgramPicker gameName={game.name} steamAppId={game.steamAppId} games={others} picked={picked} onPick={setPicked} />
              <button
                type="button"
                disabled={!picked || saving || gameExeTaken(others, picked.exe)}
                onClick={() => void saveProgram()}
                className="w-full rounded-[12px] bg-[color:var(--accent)] py-2.5 text-[11px] font-black uppercase tracking-widest text-[color:var(--rf-on-accent)] transition-transform active:scale-[0.97] disabled:opacity-40"
              >
                Use this program
              </button>
            </div>
          ) : null}
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() =>
                void openGameLayoutEditor({
                  game,
                  fallbackOpacity: miniGhostOpacity,
                  accent,
                }).catch((e) => console.error("open layout editor failed", e))
              }
              className="min-w-0 flex-1 rounded-[10px] text-left transition-colors hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent)]/50 -mx-2 px-2 py-1.5"
            >
              <p className="text-[13px] font-semibold text-stone-100 @7xl/gp:text-[14px]">Mini player layout</p>
              <p className="mt-1 text-[11px] leading-snug text-stone-500 @7xl/gp:text-[12px]">
                {layout
                  ? `${layout.x != null && layout.y != null ? "Custom" : CORNER_LABELS[layout.corner]}, ${layout.width} × ${layout.height}, ${Math.round(layout.opacity * 100)}% opacity`
                  : "None yet. Click to place the mini, or turn ghost off while playing to save it."}
              </p>
            </button>
            <button
              type="button"
              disabled={!layout}
              onClick={() => onUpdate({ layout: undefined })}
              data-tooltip={layout ? "Reset saved layout" : "No saved layout yet"}
              aria-label="Reset saved layout"
              className="shrink-0 rounded-full p-1 text-stone-500 transition-colors hover:text-stone-100 disabled:opacity-30 disabled:hover:text-stone-500"
            >
              <RotateCcw size={13} />
            </button>
          </div>
        </div>
        {!builtin ? (
          <button
            type="button"
            onClick={onRemove}
            className="flex w-full items-center justify-center gap-2 rounded-[12px] py-2 text-[11px] font-semibold text-stone-500 transition-colors hover:bg-red-500/10 hover:text-red-300"
          >
            <Trash2 size={13} />
            Remove game
          </button>
        ) : null}
      </div>
    </Card>
  );
}

export function AddControls({
  draft,
  games,
  onAdd,
  isCurrent,
}: {
  draft: GameDraft;
  games: readonly GameRecord[];
  onAdd: (game: GameRecord) => void;
  /** The exiting page keeps this mounted with old props, so mount state alone cannot say the target moved on. */
  isCurrent: () => boolean;
}) {
  const [picked, setPicked] = useState<GameProgram | null>(null);
  const [adding, setAdding] = useState(false);
  const mounted = useMounted();
  const canAdd = picked != null && !gameExeTaken(games, picked.exe) && !adding;

  const add = async () => {
    if (!picked || !canAdd) return;
    const id = `user-${crypto.randomUUID()}`;
    setAdding(true);
    // Saved before the card appears so it never flashes the placeholder.
    const folders = await setupGameProgram(id, draft, picked);
    if (!mounted.current || !isCurrent()) {
      void invoke("game_icon_delete", { id }).catch(() => {});
      return;
    }
    setAdding(false);
    onAdd({
      id,
      name: draft.name,
      exe: picked.exe,
      steamAppId: draft.steamAppId,
      xboxProductId: draft.xboxProductId,
      folders: folders.length ? folders : undefined,
      packageFamily: picked.packageFamily ?? undefined,
      installKey: picked.installKey,
      enabled: true,
      autoGhost: true,
    });
  };

  return (
    <Card label="Add to RuForge">
      <div className="space-y-4">
        <p className="text-[12px] leading-snug text-stone-400">
          Pick the game so RuForge knows when you're playing it. Installed games are found for you.
        </p>
        <GameProgramPicker gameName={draft.name} steamAppId={draft.steamAppId} games={games} picked={picked} onPick={setPicked} />
        <button
          type="button"
          disabled={!canAdd}
          onClick={() => void add()}
          className="w-full rounded-[12px] bg-[color:var(--accent)] py-3 text-[11px] font-black uppercase tracking-widest text-[color:var(--rf-on-accent)] transition-transform active:scale-[0.97] disabled:opacity-40"
        >
          Add game
        </button>
      </div>
    </Card>
  );
}
