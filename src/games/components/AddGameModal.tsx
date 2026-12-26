import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { invoke } from "@tauri-apps/api/core";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Loader2, Plus, Search } from "@/components/icons/blade/icons";
import { useSteamArt } from "../lib/steamAssets";
import { OVERLAY_EASE, motionDuration, overlayFadeTransition, overlayPanelTransition } from "@/lib/overlayMotion";
import { OVERLAY_Z_CLASS } from "@/lib/overlayZIndex";
import { cn } from "@/lib/utils";
import { showGamesRankHint } from "@/components/tips/laterHints";
import { HoverMarqueeText } from "@/components/music/HoverMarqueeText";
import { PosterButton, PosterImg } from "./GameArt";
import type { GameDraft } from "./gamePageStore";
import { BrandIcon, type BrandName } from "@/components/icons/BrandIcon";

type SearchHit = {
  steamAppId: number | null;
  xboxProductId: string | null;
  name: string;
  image: string | null;
};

type Tile = { kind: "hit"; hit: SearchHit } | { kind: "add" };

function hitKey(h: SearchHit): string {
  return h.steamAppId != null ? `steam:${h.steamAppId}` : `xbox:${h.xboxProductId}`;
}

function monogram(name: string): string {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
}

type Props = {
  open: boolean;
  onClose: () => void;
  onChoose: (draft: GameDraft) => void;
};

const SEARCH_DEBOUNCE_MS = 300;
const GAMES_HINT_DELAY_MS = 900;
const GROW_TRANSITION = { duration: 0.3, ease: OVERLAY_EASE } as const;

/** Command palette: a lone search bar that grows a poster grid of store matches underneath. */
export function AddGameModal({ open, onClose, onChoose }: Props) {
  const reduce = useReducedMotion();
  const chooseWithHint = (draft: GameDraft) => {
    onChoose(draft);
    // Waits out the modal's exit and the add page's entrance so the tip lands on the finished page.
    window.setTimeout(showGamesRankHint, GAMES_HINT_DELAY_MS);
  };

  return createPortal(
    <AnimatePresence>
      {open ? (
        <div key="add-game" className={cn("fixed inset-0", OVERLAY_Z_CLASS.fullscreen)}>
          <motion.div
            aria-hidden
            className="absolute inset-0 bg-black/65 backdrop-blur-[3px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={motionDuration(reduce, overlayFadeTransition)}
            onMouseDown={onClose}
          />
          <div className="pointer-events-none absolute inset-x-0 top-[16vh] flex justify-center px-6">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Add a game"
              className="pointer-events-auto w-full max-w-[760px]"
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
              transition={motionDuration(reduce, overlayPanelTransition)}
            >
              <Palette onClose={onClose} onChoose={chooseWithHint} reduce={Boolean(reduce)} />
            </motion.div>
          </div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}

function Palette({ onClose, onChoose, reduce }: Omit<Props, "open"> & { reduce: boolean }) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [active, setActive] = useState(-1);
  const [cols, setCols] = useState(5);
  const searchSeq = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const trimmed = query.trim();

  useEffect(() => {
    const q = query.trim();
    const seq = ++searchSeq.current;
    setActive(-1);
    if (!q) {
      setHits(null);
      setSearching(false);
      setSearchFailed(false);
      return;
    }
    setSearching(true);
    const t = window.setTimeout(() => {
      invoke<SearchHit[]>("game_search", { query: q })
        .then((next) => {
          if (seq !== searchSeq.current) return;
          setHits(next);
          setSearchFailed(false);
          setActive(-1);
        })
        .catch((e) => {
          if (seq !== searchSeq.current) return;
          console.error("game_search failed", e);
          setHits([]);
          setSearchFailed(true);
        })
        .finally(() => {
          if (seq === searchSeq.current) setSearching(false);
        });
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [query]);

  const firstLoad = searching && hits == null;
  const tiles = useMemo<Tile[]>(() => {
    if (!trimmed) return [];
    const found: Tile[] = firstLoad ? [] : (hits ?? []).map((hit) => ({ kind: "hit", hit }));
    return [...found, { kind: "add" }];
  }, [trimmed, firstLoad, hits]);
  const empty = !firstLoad && hits != null && hits.length === 0;

  const choose = useCallback(
    (tile: Tile) => {
      if (tile.kind === "add") onChoose({ name: trimmed });
      else
        onChoose({
          name: tile.hit.name,
          steamAppId: tile.hit.steamAppId ?? undefined,
          xboxProductId: tile.hit.xboxProductId ?? undefined,
        });
    },
    [onChoose, trimmed],
  );

  // Capture phase so Settings' own Esc handler underneath does not also close Settings.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === "Tab") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  useLayoutEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setCols(el.clientWidth >= 560 ? 5 : 4));
    ro.observe(el);
    return () => ro.disconnect();
  }, [trimmed]);

  useEffect(() => {
    if (active < 0) return;
    gridRef.current
      ?.querySelector<HTMLElement>(`[data-tile-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const onInputKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const n = tiles.length;
    if (e.key === "Enter") {
      e.preventDefault();
      if (active >= 0 && tiles[active]) choose(tiles[active]);
      else if (!searching && n > 0) choose(tiles[0]!);
      return;
    }
    if (!n) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i < 0 ? 0 : Math.min(n - 1, i + cols)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i < cols ? -1 : i - cols));
    } else if (active >= 0 && e.key === "ArrowRight") {
      e.preventDefault();
      setActive((i) => Math.min(n - 1, i + 1));
    } else if (active >= 0 && e.key === "ArrowLeft") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    }
  };

  const activeId = active >= 0 ? `add-game-tile-${active}` : undefined;

  return (
    <div className="rf-dialog-rim shadow-dialog">
      <div className="rf-dialog-well overflow-hidden">
        <div className="group flex h-16 items-center gap-3.5 pl-5 pr-3.5">
          <Search
            size={20}
            className="shrink-0 text-stone-500 transition-colors duration-150 group-focus-within:text-[color:var(--accent)]"
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onInputKey}
            placeholder="Search Steam and the Microsoft Store"
            autoFocus
            spellCheck={false}
            autoComplete="off"
            role="combobox"
            aria-expanded={tiles.length > 0}
            aria-controls="add-game-results"
            aria-activedescendant={activeId}
            aria-label="Search Steam and the Microsoft Store"
            className="h-full min-w-0 flex-1 bg-transparent text-[18px] font-semibold text-stone-100 outline-none placeholder:font-medium placeholder:text-stone-600"
          />
          <span className="flex w-5 shrink-0 justify-center text-stone-500">
            {searching ? <Loader2 size={17} className="animate-spin" /> : null}
          </span>
          <button
            type="button"
            tabIndex={-1}
            onClick={onClose}
            data-tooltip="Close"
            className="shrink-0 rounded-[8px] bg-[color:var(--rf-field)] px-2 py-1 text-[11px] font-bold tracking-wide text-stone-400 transition-colors duration-150 hover:bg-[color:var(--rf-field-hover)] hover:text-stone-100"
          >
            Esc
          </button>
        </div>

        <GrowBody open={Boolean(trimmed)} reduce={reduce}>
          <div
            id="add-game-results"
            role="listbox"
            aria-label="Games"
            className="rf-scrollbar max-h-[calc(84vh-150px)] overflow-y-auto px-4 pb-5 pt-2"
          >
            <div
              ref={gridRef}
              className={cn(
                "grid gap-x-4 gap-y-5 transition-opacity duration-200",
                searching && !firstLoad && "opacity-55",
              )}
              style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
              onMouseLeave={() => setActive(-1)}
            >
              {firstLoad
                ? Array.from({ length: cols - 1 }, (_, i) => <SkeletonTile key={`sk-${i}`} />)
                : null}
              {tiles.map((tile, i) =>
                tile.kind === "add" ? (
                  <AddTile
                    key="add"
                    index={i}
                    query={trimmed}
                    caption={!empty}
                    active={active === i}
                    onHover={() => setActive(i)}
                    onClick={() => choose(tile)}
                  />
                ) : (
                  <HitTile
                    key={hitKey(tile.hit)}
                    index={i}
                    hit={tile.hit}
                    active={active === i}
                    onHover={() => setActive(i)}
                    onClick={() => choose(tile)}
                  />
                ),
              )}
              {empty ? (
                <p
                  className="self-center px-2 text-[14px] font-medium text-stone-400"
                  style={{ gridColumn: `span ${cols - 1}` }}
                >
                  {searchFailed
                    ? "couldn't reach the stores. add it by name for now."
                    : "dang.. no store has a game called that."}
                </p>
              ) : null}
            </div>
          </div>
        </GrowBody>
      </div>
    </div>
  );
}

/** Grows to the measured height of its content, and keeps its last content while it closes. */
function GrowBody({ open, reduce, children }: { open: boolean; reduce: boolean; children: React.ReactNode }) {
  const innerRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  const transition = reduce ? { duration: 0 } : GROW_TRANSITION;

  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);

  return (
    <AnimatePresence initial={false} onExitComplete={() => setHeight(null)}>
      {open ? (
        <motion.div
          key="body"
          className="overflow-hidden"
          initial={{ height: 0 }}
          animate={{ height: height ?? "auto" }}
          exit={{ height: 0 }}
          transition={transition}
        >
          <div ref={innerRef}>{children}</div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

type TileProps = { index: number; active: boolean; onHover: () => void; onClick: () => void };

function TileShell({
  index,
  active,
  onHover,
  onClick,
  label,
  poster,
  title,
  meta,
}: TileProps & { label: string; poster: React.ReactNode; title: React.ReactNode; meta?: React.ReactNode }) {
  return (
    <PosterButton
      id={`add-game-tile-${index}`}
      data-tile-index={index}
      role="option"
      aria-selected={active}
      aria-label={label}
      tabIndex={-1}
      active={active}
      onMouseMove={active ? undefined : onHover}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      poster={<span className="relative block aspect-[2/3] overflow-hidden rounded-[16px] bg-[color:var(--rf-field)]">{poster}</span>}
      title={title}
      meta={meta}
    />
  );
}

function HitTile({ hit, ...rest }: TileProps & { hit: SearchHit }) {
  const fallback = (
    <span className="absolute inset-0 flex items-center justify-center bg-[color:var(--rf-field-raised)] text-[38px] font-black tracking-tight text-stone-600">
      {monogram(hit.name)}
    </span>
  );
  const art = useSteamArt(hit.steamAppId);
  const image = hit.image ? [hit.image] : [];
  const cover = hit.steamAppId == null ? image : art ? [...art.cover, ...image] : [];
  return (
    <TileShell
      {...rest}
      label={hit.name}
      poster={
        <>
          <PosterImg key={cover.join("|")} src={cover} fallback={fallback} />
          {/* Top corner: store covers keep their logo low, so marks there would sit on it. */}
          <span className="absolute right-2 top-2 flex gap-1">
            {hit.steamAppId != null ? <StoreMark icon="steam" label="Steam" /> : null}
            {hit.xboxProductId != null ? <StoreMark icon="microsoft" label="Microsoft Store" /> : null}
          </span>
        </>
      }
      title={<HoverMarqueeText text={hit.name} active={rest.active} />}
    />
  );
}

function StoreMark({ icon, label }: { icon: BrandName; label: string }) {
  return (
    <span
      data-tooltip={label}
      className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-black/70 text-stone-200"
    >
      <BrandIcon name={icon} size={13} />
    </span>
  );
}

function AddTile({ query, caption, ...rest }: TileProps & { query: string; caption: boolean }) {
  return (
    <TileShell
      {...rest}
      label={`Add ${query} by name`}
      poster={
        <span
          className={cn(
            "absolute inset-0 flex flex-col items-center justify-center gap-3 px-3 text-center transition-colors duration-150",
            rest.active ? "text-[color:var(--accent)]" : "text-stone-500",
          )}
        >
          <Plus size={30} />
          {caption ? <span className="text-[12px] font-medium text-stone-500">Not in the stores?</span> : null}
        </span>
      }
      title={<HoverMarqueeText text={`Add "${query}"`} active={rest.active} />}
      meta="by name"
    />
  );
}

function SkeletonTile() {
  return (
    <div aria-hidden className="flex min-w-0 flex-col">
      <span className="block aspect-[2/3] animate-pulse rounded-[16px] bg-[color:var(--rf-field)]" />
      <span className="mt-2.5 block h-3 w-3/4 animate-pulse rounded-full bg-[color:var(--rf-field)]" />
    </div>
  );
}
