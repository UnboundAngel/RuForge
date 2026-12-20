import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { BookOpen, CloudOff, Pin, Plus, RotateCcw } from "lucide-react";
import type { GameRecord } from "../lib/games";
import {
  GUIDES_REFRESHED_EVENT,
  matchGuidesGame,
  type GameGuides,
  type GuideOpenMode,
  type GuideResource,
  type GuidesFetch,
  type GuidesIndex,
  type GuidesIndexEntry,
} from "../lib/guides";
import { cn } from "@/lib/utils";
import type { MenuAt } from "@/components/music/musicMenuUi";
import { ResourceCardFace } from "./guides/ResourceCardFace";
import { OPEN_MODE, CARD_SURFACE, RESOURCE_CARD_CLASS } from "./guides/resourceCardTokens";
import { ResourceMenu } from "./guides/ResourceMenu";
import { glanceAvailable, openResource, useOpenMode } from "./openResource";
import { SuggestResourceModal } from "./SuggestResourceModal";
import { useGameActions } from "./useGameActions";
import { recordActivity } from "@/lib/activityLog";

type GuidesState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "none"; offline: boolean; fetchedAt: number }
  | { status: "ready"; entry: GuidesIndexEntry; guides: GameGuides; offline: boolean; fetchedAt: number };

export type GuidesGame = Pick<GameRecord, "id" | "name" | "steamAppId" | "xboxProductId" | "pinnedResource">;

function useGameGuides(game: GuidesGame) {
  const [state, setState] = useState<GuidesState>({ status: "loading" });
  const seq = useRef(0);
  const matchKey = `${game.steamAppId ?? ""}|${game.xboxProductId ?? ""}|${game.name}`;
  const gameRef = useRef(game);
  gameRef.current = game;

  const load = useCallback(async (force: boolean) => {
    const id = ++seq.current;
    try {
      const index = await invoke<GuidesFetch<GuidesIndex>>("guides_index", { force });
      if (id !== seq.current) return;
      const entry = matchGuidesGame(gameRef.current, index.data.games);
      if (!entry) {
        setState({ status: "none", offline: index.offline, fetchedAt: index.fetchedAt });
        return;
      }
      const file = await invoke<GuidesFetch<GameGuides>>("guides_game", { slug: entry.slug, force });
      if (id !== seq.current) return;
      setState({
        status: "ready",
        entry,
        guides: file.data,
        offline: file.offline || index.offline,
        fetchedAt: Math.min(file.fetchedAt, index.fetchedAt),
      });
    } catch (e) {
      if (id !== seq.current) return;
      if (e === "not_found") setState({ status: "none", offline: false, fetchedAt: Date.now() });
      else {
        console.error("guides load failed", e);
        setState((s) => (s.status === "ready" || s.status === "none" ? { ...s, offline: true } : { status: "failed" }));
      }
    }
  }, []);

  useEffect(() => {
    setState({ status: "loading" });
    void load(false);
  }, [matchKey, load]);

  useEffect(() => {
    let off: (() => void) | undefined;
    let gone = false;
    void listen(GUIDES_REFRESHED_EVENT, () => void load(false)).then((u) => {
      if (gone) u();
      else off = u;
    });
    return () => {
      gone = true;
      off?.();
    };
  }, [load]);

  const retry = useCallback(() => {
    setState((s) => (s.status === "failed" ? { status: "loading" } : s));
    void load(true);
  }, [load]);

  return { state, retry };
}

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

function ago(ms: number): string {
  const mins = Math.round((Date.now() - ms) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return rtf.format(-mins, "minute");
  const hours = Math.round(mins / 60);
  if (hours < 48) return rtf.format(-hours, "hour");
  return rtf.format(-Math.round(hours / 24), "day");
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Community sites for one game, grouped by the sections the data repo gives them. */
export function GuidesTab({ game }: { game: GuidesGame }) {
  const { state, retry } = useGameGuides(game);
  const { setPinnedResource } = useGameActions();
  const [suggest, setSuggest] = useState<{ open: boolean; section: string }>({ open: false, section: "" });
  const openSuggest = (section = "") => setSuggest({ open: true, section });
  const pinnedUrl = game.pinnedResource?.url ?? null;

  const togglePin = useCallback(
    (resource: GuideResource) => {
      if (pinnedUrl === resource.url) setPinnedResource(game.id, null);
      else setPinnedResource(game.id, { url: resource.url, name: resource.name });
    },
    [game.id, pinnedUrl, setPinnedResource],
  );

  const sections = state.status === "ready" ? state.guides.sections : [];
  const total = useMemo(() => sections.reduce((n, s) => n + s.resources.length, 0), [sections]);

  return (
    <>
      {state.status === "loading" ? (
        <GuidesSkeleton />
      ) : state.status === "failed" ? (
        <GuidesFailed onRetry={retry} />
      ) : state.status === "none" ? (
        <>
          {state.offline ? <OfflineNotice fetchedAt={state.fetchedAt} onRetry={retry} /> : null}
          <NoGuides name={game.name} onSuggest={() => openSuggest()} />
        </>
      ) : (
        <div className="min-w-0">
          <div className="mb-9 flex items-end justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-2xl font-bold tracking-tight text-stone-50">Community guides</h2>
              <p className="mt-1 text-[13px] font-medium text-stone-500">
                {plural(total, "site")} in {plural(sections.length, "section")}, picked by players and checked by hand
              </p>
            </div>
            <SuggestButton onClick={() => openSuggest()} />
          </div>
          {state.offline ? <OfflineNotice fetchedAt={state.fetchedAt} onRetry={retry} /> : null}
          <div className="flex flex-col gap-11">
            {sections.map((section) => (
              <section key={section.title} aria-label={section.title}>
                <div className="mb-4 flex items-baseline gap-2.5">
                  <h3 className="text-[19px] font-bold tracking-tight text-stone-50">{section.title}</h3>
                  <span className="text-[13px] font-semibold tabular-nums text-stone-600">
                    {section.resources.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => openSuggest(section.title)}
                    data-tooltip={`Suggest a site for ${section.title}`}
                    aria-label={`Suggest a site for ${section.title}`}
                    className="ml-auto flex h-8 items-center gap-1.5 self-center rounded-full px-3 text-[12px] font-semibold text-stone-500 outline-none transition-colors hover:bg-[color:var(--rf-field)] hover:text-[color:var(--accent)] focus-visible:bg-[color:var(--rf-field)] focus-visible:text-[color:var(--accent)] active:scale-[0.97]"
                  >
                    <Plus size={14} strokeWidth={2.5} />
                    Add
                  </button>
                </div>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3">
                  {section.resources.map((r) => (
                    <ResourceCard
                      key={r.url}
                      gameId={game.id}
                      resource={r}
                      pinned={pinnedUrl === r.url}
                      onTogglePin={() => togglePin(r)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}
      <SuggestResourceModal
        open={suggest.open}
        onClose={() => setSuggest((s) => ({ ...s, open: false }))}
        game={game}
        entry={state.status === "ready" ? state.entry : null}
        sections={sections.map((s) => s.title)}
        initialSection={suggest.section}
      />
    </>
  );
}

function SuggestButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-10 shrink-0 items-center gap-2 rounded-[12px] bg-[color:var(--accent)] pl-3.5 pr-4 text-[13px] font-bold text-[color:var(--rf-on-accent)] transition-[filter,transform] duration-150 hover:brightness-110 active:scale-[0.97]"
    >
      <Plus size={16} strokeWidth={2.75} />
      Suggest a site
    </button>
  );
}

function PinButton({ pinned, menuOpen, onToggle }: { pinned: boolean; menuOpen: boolean; onToggle: () => void }) {
  const tip = pinned ? "Unpin" : "Pin for in-game glance";
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle();
      }}
      data-tooltip={tip}
      aria-label={tip}
      aria-pressed={pinned}
      className={cn(
        "absolute bottom-3 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-full outline-none transition-[opacity,color,transform,background-color] duration-150",
        CARD_SURFACE,
        "active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:color-mix(in_srgb,var(--accent),transparent_40%)]",
        pinned
          ? "opacity-100 text-[color:var(--accent)]"
          : "text-stone-400 opacity-0 hover:text-stone-100 group-hover/resource:opacity-100 group-focus-within/resource:opacity-100 focus-visible:opacity-100",
        menuOpen && !pinned && "opacity-100",
      )}
    >
      <Pin size={15} strokeWidth={2.25} className={pinned ? "fill-current" : undefined} />
    </button>
  );
}

function ResourceCard({
  gameId,
  resource,
  pinned,
  onTogglePin,
}: {
  gameId: string;
  resource: GuideResource;
  pinned: boolean;
  onTogglePin: () => void;
}) {
  const [hover, setHover] = useState(false);
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const cardRef = useRef<HTMLButtonElement>(null);
  const mode = useOpenMode(resource);
  const openFromGuides = (el: HTMLElement | null, force?: GuideOpenMode) => {
    recordActivity({ kind: "guide_opened", gameId, guideId: resource.url });
    openResource(resource, el, force);
  };
  return (
    <>
      <div
        className={cn(
          "group/resource relative transition-[transform,box-shadow] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]",
          (hover || menu) && "-translate-y-0.5 shadow-[0_12px_30px_rgba(0,0,0,0.32)]",
        )}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
      >
        <button
          ref={cardRef}
          type="button"
          onClick={(e) => openFromGuides(e.currentTarget)}
          onContextMenu={(e) => {
            e.preventDefault();
            setMenu({ x: e.clientX, y: e.clientY, placement: "cursor" });
          }}
          onFocus={() => setHover(true)}
          onBlur={() => setHover(false)}
          aria-label={`${resource.name}, ${OPEN_MODE[mode].action.toLowerCase()}`}
          className={cn(
            RESOURCE_CARD_CLASS,
            "w-full outline-2 -outline-offset-2 outline-transparent transition-[outline-color,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-[color:color-mix(in_srgb,var(--accent),transparent_40%)] active:translate-y-0 active:scale-[0.985]",
          )}
        >
          <ResourceCardFace resource={resource} active={hover || !!menu} mode={mode} />
        </button>
        {glanceAvailable() ? <PinButton pinned={pinned} menuOpen={!!menu} onToggle={onTogglePin} /> : null}
      </div>
      <ResourceMenu
        resource={resource}
        at={menu}
        card={cardRef}
        onClose={() => setMenu(null)}
        onOpen={(force) => openFromGuides(cardRef.current, force)}
      />
    </>
  );
}

function OfflineNotice({ fetchedAt, onRetry }: { fetchedAt: number; onRetry: () => void }) {
  return (
    <div className="mb-8 flex items-center gap-3.5 rounded-[16px] bg-[color:var(--rf-well-raised)] py-3 pl-4 pr-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[color:var(--rf-field)] text-stone-400">
        <CloudOff size={17} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold text-stone-200">You're offline</p>
        <p className="text-[12px] font-medium text-stone-500">Showing the copy saved {ago(fetchedAt)}.</p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="flex h-8 items-center gap-1.5 rounded-[10px] bg-[color:var(--rf-field)] px-3 text-[12px] font-semibold text-stone-300 transition-colors hover:bg-[color:var(--rf-field-hover)] hover:text-stone-50 active:scale-[0.97]"
      >
        <RotateCcw size={13} />
        Retry
      </button>
    </div>
  );
}

function NoGuides({ name, onSuggest }: { name: string; onSuggest: () => void }) {
  return (
    <div className="flex flex-col items-center pt-16 pb-20 text-center">
      <span className="flex h-20 w-20 items-center justify-center rounded-[24px] bg-[color:color-mix(in_srgb,var(--accent),transparent_86%)] text-[color:var(--accent)]">
        <BookOpen size={34} strokeWidth={1.75} />
      </span>
      <p className="mt-6 text-[17px] font-bold text-stone-100">No guides for {name} yet</p>
      <p className="mt-1.5 max-w-md text-[13px] font-medium leading-relaxed text-stone-500">
        Know a wiki, map or tool you keep going back to? Send it in. Once someone checks it, it shows up here for
        everyone.
      </p>
      <div className="mt-7">
        <SuggestButton onClick={onSuggest} />
      </div>
    </div>
  );
}

function GuidesFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center py-24 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-[20px] bg-[color:var(--rf-well-raised)] text-stone-400">
        <CloudOff size={26} />
      </span>
      <p className="mt-5 text-[15px] font-semibold text-stone-200">Couldn't load the guides</p>
      <p className="mt-1.5 max-w-sm text-[13px] font-medium text-stone-500">
        ruforge.app didn't answer and there's no saved copy yet.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-6 flex h-10 items-center gap-2 rounded-[12px] bg-[color:var(--rf-field)] px-4 text-[13px] font-bold text-stone-100 transition-colors hover:bg-[color:var(--rf-field-hover)] active:scale-[0.97]"
      >
        <RotateCcw size={14} strokeWidth={2.5} />
        Try again
      </button>
    </div>
  );
}

function GuidesSkeleton() {
  return (
    <div aria-hidden>
      <div className="mb-9 h-7 w-56 animate-pulse rounded-full bg-[color:var(--rf-field)]" />
      {[3, 2].map((n, s) => (
        <div key={s} className="mb-11">
          <div className="mb-4 h-4 w-28 animate-pulse rounded-full bg-[color:var(--rf-field)]" />
          <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3">
            {Array.from({ length: n }, (_, i) => (
              <div key={i} className="overflow-hidden rounded-[18px] bg-[color:var(--rf-well-raised)]">
                <div className="h-[72px] animate-pulse bg-[color:var(--rf-field)]" />
                <div className="-mt-7 px-4">
                  <div className="h-14 w-14 rounded-[16px] bg-[color:var(--rf-field-hover)] outline-[5px] outline-[color:var(--rf-well-raised)]" />
                </div>
                <div className="space-y-2.5 px-4 pb-4 pt-3.5">
                  <div className="h-3.5 w-2/5 animate-pulse rounded-full bg-[color:var(--rf-field)]" />
                  <div className="h-3 w-4/5 animate-pulse rounded-full bg-[color:var(--rf-field)]" />
                  <div className="h-2.5 w-1/4 animate-pulse rounded-full bg-[color:var(--rf-field)]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
