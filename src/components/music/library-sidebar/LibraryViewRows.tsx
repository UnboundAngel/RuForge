import { useState, type ReactNode } from "react";
import { Pin, Volume2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { HoverMarqueeText } from "../HoverMarqueeText";
import type { LibraryView } from "../musicLibrarySidebar";
import { songs } from "./songCount";
import { RAIL_COVER } from "./sidebarTokens";

/** What every layout of a Your Library entry draws; `cover` fills whatever box the layout gives it. */
export type LibraryEntryLook = {
  title: string;
  kind: "Playlist" | "Artist";
  count: number;
  cover: ReactNode;
  /** Artists wear round art. */
  round: boolean;
  pinned: boolean;
  playing: boolean;
  /** Active, dropping or merge target: the layouts that cover their own fill tint over the art. */
  lit: boolean;
};

type ViewProps = LibraryEntryLook & {
  /** Hover and state fill plus click, drag and drop wiring, shared by every layout. */
  surface: string;
  events: Record<string, unknown>;
};

const PLAYING_ICON = (size: number) => (
  <Volume2 size={size} className="shrink-0 text-[color:var(--music-accent)]" aria-label="Now playing" />
);

function CoverBox({ round, className, children }: { round: boolean; className: string; children: ReactNode }) {
  return <span className={cn("block shrink-0 overflow-hidden", className, round && "rounded-full")}>{children}</span>;
}

function titleTone(playing: boolean, rest = "text-white") {
  return playing ? "text-[color:var(--music-accent)]" : rest;
}

function useHover() {
  const [hovered, setHovered] = useState(false);
  return { hovered, hover: { onMouseEnter: () => setHovered(true), onMouseLeave: () => setHovered(false) } };
}

/** The original layout: 48px art, title over "Playlist · 12 songs". */
export function ListEntry(p: ViewProps) {
  const { hovered, hover } = useHover();
  return (
    <button type="button" {...p.events} {...hover} className={cn("flex items-center gap-3 w-full p-2 text-left", p.surface)}>
      <CoverBox round={p.round} className="w-12 h-12 rounded-md">
        {p.cover}
      </CoverBox>
      <span className="min-w-0 flex-1">
        <HoverMarqueeText text={p.title} active={hovered} className={cn("text-base", titleTone(p.playing))} />
        <span className="flex items-center gap-1.5 min-w-0 text-sm text-white/60">
          {p.pinned && <Pin size={13} className="shrink-0 rotate-45 fill-current text-[color:var(--music-accent)]" />}
          <span className="truncate">{`${p.kind} · ${songs(p.count)}`}</span>
        </span>
      </span>
      {p.playing && PLAYING_ICON(16)}
    </button>
  );
}

/** Dense: one line each, a thumbnail of the art, the song count right-aligned. */
export function CompactEntry(p: ViewProps) {
  const { hovered, hover } = useHover();
  return (
    <button
      type="button"
      {...p.events}
      {...hover}
      className={cn("flex items-center gap-2.5 w-full h-9 px-2 text-left", p.surface)}
    >
      <CoverBox round={p.round} className="w-6 h-6 rounded-[4px]">
        {p.cover}
      </CoverBox>
      <span className="min-w-0 flex-1">
        <HoverMarqueeText text={p.title} active={hovered} className={cn("text-[14px]", titleTone(p.playing, "text-white/90"))} />
      </span>
      {p.pinned && <Pin size={12} className="shrink-0 rotate-45 fill-current text-[color:var(--music-accent)]" />}
      {p.playing ? (
        PLAYING_ICON(14)
      ) : (
        <span className="shrink-0 tabular-nums text-[12px] text-white/45" aria-label={songs(p.count)}>
          {p.count}
        </span>
      )}
    </button>
  );
}

/** Art only, edge to edge; the name rises out of a scrim on hover (and stays up on the open one). */
export function WallEntry(p: ViewProps) {
  return (
    <button
      type="button"
      {...p.events}
      aria-label={`${p.title}, ${p.kind}, ${songs(p.count)}`}
      data-lit={p.lit || undefined}
      className={cn("rf-lib-tile block w-full p-1 text-left", p.surface)}
    >
      <span className={cn("rf-lib-tile-art relative block aspect-square overflow-hidden", p.round ? "rounded-full" : "rounded-[8px]")}>
        {p.cover}
        <span className={cn("rf-lib-tile-caption absolute inset-x-0 bottom-0 px-2 pb-1.5 pt-6", p.round && "text-center")}>
          <span className={cn("block truncate text-[13px] font-semibold", titleTone(p.playing))}>{p.title}</span>
        </span>
        {p.playing && (
          <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/70">
            {PLAYING_ICON(13)}
          </span>
        )}
      </span>
    </button>
  );
}

function BannerBackdrop({ cover }: { cover: ReactNode }) {
  return (
    <>
      <span className="rf-lib-banner-bg absolute inset-0 -z-10" aria-hidden>
        {cover}
      </span>
      <span className="rf-lib-banner-scrim absolute inset-0 -z-10" aria-hidden />
    </>
  );
}

/** Each layout folded into the collapsed rail: bare art at that layout's density. */
const RAIL_BUTTON: Record<LibraryView, string> = {
  list: "p-2",
  compact: "p-1",
  wall: "rf-lib-tile p-0.5",
  banners: "rf-lib-banner isolate flex items-center justify-center w-[60px] h-[60px] overflow-hidden",
};

/** A collapsed-rail entry in the chosen layout; the name lives in its tooltip. */
export function RailEntry({ view, ...p }: ViewProps & { view: LibraryView }) {
  return (
    <button
      type="button"
      {...p.events}
      data-lit={p.lit || undefined}
      className={cn("rf-music-tooltip-anchor relative shrink-0", p.surface, RAIL_BUTTON[view])}
      aria-label={p.title}
      data-tooltip={`${p.title} · ${p.kind} · ${songs(p.count)}`}
    >
      {view === "banners" && <BannerBackdrop cover={p.cover} />}
      <CoverBox round={p.round} className={RAIL_COVER[view]}>
        {p.cover}
      </CoverBox>
    </button>
  );
}

/** Wide: the art, blurred, becomes the row's backdrop; the cover and a bold title sit on it. */
export function BannerEntry(p: ViewProps) {
  const { hovered, hover } = useHover();
  return (
    <button
      type="button"
      {...p.events}
      {...hover}
      data-lit={p.lit || undefined}
      className={cn(
        p.surface,
        "rf-lib-banner relative isolate flex items-center gap-3 w-full h-[72px] px-2.5 overflow-hidden rounded-[12px] text-left",
      )}
    >
      <BannerBackdrop cover={p.cover} />
      <CoverBox round={p.round} className="w-[52px] h-[52px] rounded-[8px]">
        {p.cover}
      </CoverBox>
      <span className="min-w-0 flex-1">
        <HoverMarqueeText text={p.title} active={hovered} className={cn("text-[15px] font-bold", titleTone(p.playing))} />
        <span className="flex items-center gap-1.5 min-w-0 text-[12px] text-white/70">
          {p.pinned && <Pin size={12} className="shrink-0 rotate-45 fill-current text-[color:var(--music-accent)]" />}
          <span className="truncate">{songs(p.count)}</span>
        </span>
      </span>
      {p.playing && PLAYING_ICON(16)}
    </button>
  );
}
