import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { X } from "@/components/icons/blade/icons";
import { BladeIcon } from "@/components/icons/blade/BladeIcon";
import { RuForgeCaptureTrigger } from "@/components/dev-captures/RuForgeCaptureTrigger";
import { BuildIris, BuildPlate } from "@/components/navigation/BuildPlate";
import { matchHotkeyEvent, useHotkeyTooltip } from "@/hooks/useHotkeys";
import { cn } from "@/lib/utils";
import { bestCoverPath } from "@/mediaKind";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { MusicView } from "@/store/types";
import { MusicSearchSuggestions, type MusicSearchSuggestion } from "./MusicSearchSuggestions";
import { forgetMusicSearch, rememberMusicSearch, useMusicSearchHistory } from "./musicSearchHistory";
import { useMusicLibraryTracks, useMusicPlaylistRecords } from "./useMusicPlaylists";
import { MUSIC_ICON_HOVER } from "./musicNavStyles";
import { searchMusicLibrary } from "./musicLibrarySearch";
import type { PlayHistoryEntry } from "./musicPlayHistory";
import type { MediaFile } from "@/types";

type RecentItem = Extract<MusicSearchSuggestion, { kind: "search" | "play" }>;

const MAX_RECENT_PLAYS = 8;
const MAX_SUGGESTIONS = 14;

const MUSIC_SEARCH_HOTKEY = ["music.search"] as const;

type Props = {
  activeView: MusicView;
  captureScreenLabel: string;
  onSelect: (view: MusicView) => void;
  /** Opens YouTube Music search results in Explore. */
  onSearchYoutubeMusic: (query: string) => void;
  /** Newest first. */
  recentPlays: PlayHistoryEntry[];
  onPlayFile: (file: MediaFile) => void;
};

/**
 * Spotify's top bar: Home button and a "What do you want to play?" pill in the titlebar band.
 * Centered like Spotify's. The Dynamic Island moves into the gap between the logo and Home on the music surface.
 * Enter searches YouTube Music; the browse icon opens Explore.
 * App.tsx leaves a matching gap in the window drag strip.
 */
export function MusicTopBar({
  activeView,
  captureScreenLabel,
  onSelect,
  onSearchYoutubeMusic,
  recentPlays,
  onPlayFile,
}: Props) {
  const musicDetail = useRuforgeStore((s) => s.musicDetail);
  const [query, setQuery] = useState("");
  const homeTooltip = useHotkeyTooltip("Home", "music.goHome");
  const searchTooltip = useHotkeyTooltip("Search YouTube Music", "music.search");
  const exploreTooltip = useHotkeyTooltip("Explore YouTube Music", "music.goExplore");
  const [focused, setFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const history = useMusicSearchHistory();
  const tracks = useMusicLibraryTracks();
  const playlists = useMusicPlaylistRecords();
  const openMusicPlaylist = useRuforgeStore((s) => s.openMusicPlaylist);
  const openMusicAlbum = useRuforgeStore((s) => s.openMusicAlbum);
  const openMusicArtist = useRuforgeStore((s) => s.openMusicArtist);

  const libraryHits = useMemo(
    () => (focused ? searchMusicLibrary(query, tracks, playlists) : []),
    [focused, query, tracks, playlists],
  );

  const suggestions = useMemo((): MusicSearchSuggestion[] => {
    if (!focused) return [];
    const needle = query.trim().toLowerCase();
    const songPaths = new Set(libraryHits.flatMap((h) => (h.kind === "song" ? [h.file.path] : [])));
    const searches: RecentItem[] = history
      .filter((h) => !needle || h.query.toLowerCase().includes(needle))
      .map((h) => {
        const lower = h.query.toLowerCase();
        const hit = tracks.find((t) => t.name.toLowerCase().includes(lower));
        return { kind: "search", key: `s:${h.query}`, query: h.query, thumb: hit ? bestCoverPath(hit) : null, at: h.at };
      });
    const byPath = new Map(tracks.map((t) => [t.path, t]));
    const plays: RecentItem[] = [];
    for (const e of recentPlays) {
      if (plays.length >= MAX_RECENT_PLAYS) break;
      const file = byPath.get(e.path);
      if (!file || songPaths.has(e.path)) continue;
      if (needle && !`${e.title} ${e.artist}`.toLowerCase().includes(needle)) continue;
      plays.push({ kind: "play", key: `p:${e.path}`, file, title: e.title, artist: e.artist, thumb: bestCoverPath(file), at: e.playedAt });
    }
    const recent = [...searches, ...plays].sort((a, b) => b.at - a.at);
    if (!needle) return recent.slice(0, MAX_SUGGESTIONS);
    const youtube: MusicSearchSuggestion = { kind: "youtube", key: "yt", query: query.trim() };
    return [youtube, ...libraryHits, ...recent].slice(0, MAX_SUGGESTIONS);
  }, [focused, query, history, tracks, recentPlays, libraryHits]);
  const open = suggestions.length > 0;

  // Highlight what a bare Enter will do: the best library match, else the YouTube Music row.
  useEffect(() => {
    setActiveIndex(query.trim() ? (libraryHits.length > 0 ? 1 : 0) : -1);
  }, [query, focused, libraryHits.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (matchHotkeyEvent(e, MUSIC_SEARCH_HOTKEY)) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const pick = (item: MusicSearchSuggestion) => {
    if (item.kind === "search") {
      setQuery(item.query);
      return;
    }
    const typed = query.trim();
    if (typed) rememberMusicSearch(typed);
    switch (item.kind) {
      case "youtube":
        onSearchYoutubeMusic(item.query);
        break;
      case "play":
      case "song":
        onPlayFile(item.file);
        break;
      case "playlist":
        openMusicPlaylist(item.id);
        break;
      case "album":
        openMusicAlbum(item.artistKey, item.albumKey);
        break;
      case "artist":
        openMusicArtist(item.artistKey);
        break;
    }
    if (item.kind !== "youtube") setQuery("");
    inputRef.current?.blur();
  };

  const homeActive = activeView === "home" && !musicDetail;
  const exploreActive = activeView === "explore";

  return (
    // Drag region too: App.tsx's strips stop short of the centered group, so its gaps and the logo margins drag from here.
    <div className="absolute inset-x-0 top-0 z-[60] h-[var(--rf-titlebar-h)]" data-tauri-drag-region>
      <BuildIris ink="var(--music-accent)" hubX="30px" hubY="calc(var(--rf-titlebar-h) / 2)" />
      <div className="absolute left-4 top-1/2 flex -translate-y-1/2 items-center gap-2.5 pointer-events-auto" data-rf-brand>
        <RuForgeCaptureTrigger
          screenLabel={captureScreenLabel}
          className="rf-music-tooltip-anchor"
          imgClassName="h-7 w-7 object-cover"
        />
        <BuildPlate ink="var(--music-accent)" />
      </div>

      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center gap-2 pointer-events-none">
        <button
          type="button"
          onClick={() => onSelect("home")}
          className={cn(
            "rf-music-tooltip-anchor rf-music-press pointer-events-auto h-[var(--rf-titlebar-ctl-h)] w-[var(--rf-titlebar-ctl-h)] shrink-0 flex items-center justify-center rounded-full bg-white/[0.08] transition-colors duration-200",
            homeActive
              ? "text-[color:var(--music-accent)]"
              : cn("text-white/60 hover:text-white", MUSIC_ICON_HOVER),
          )}
          aria-label={homeTooltip}
          aria-current={homeActive ? "page" : undefined}
          data-tooltip={homeTooltip}
        >
          <BladeIcon name="music-home" size={18} />
        </button>

        <div className="pointer-events-auto relative h-[var(--rf-titlebar-ctl-h)] w-[var(--rf-music-search-w)]">
          <AnimatePresence>
            {open && (
              <MusicSearchSuggestions
                items={suggestions}
                activeIndex={activeIndex}
                onHover={setActiveIndex}
                onPick={pick}
                onRemoveSearch={forgetMusicSearch}
              />
            )}
          </AnimatePresence>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const active = activeIndex >= 0 ? suggestions[activeIndex] : undefined;
              if (active) pick(active);
            }}
            className={cn(
              "relative flex h-[var(--rf-titlebar-ctl-h)] items-center rounded-full border text-white/80 transition-colors duration-200",
              focused
                ? "border-white/[0.16] bg-white/[0.12]"
                : "border-transparent bg-white/[0.08] hover:bg-white/[0.11]",
            )}
          >
            <button
              type="submit"
              className="rf-music-press w-10 h-[var(--rf-titlebar-ctl-h)] shrink-0 flex items-center justify-center rounded-full hover:text-white"
              aria-label="Search YouTube Music"
              tabIndex={-1}
            >
              <BladeIcon name="search" size={18} />
            </button>
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setQuery("");
                  inputRef.current?.blur();
                } else if (e.key === "ArrowDown" && open) {
                  e.preventDefault();
                  setActiveIndex((i) => (i + 1) % suggestions.length);
                } else if (e.key === "ArrowUp" && open) {
                  e.preventDefault();
                  setActiveIndex((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
                }
              }}
              placeholder="What do you want to play?"
              aria-label={searchTooltip}
              aria-expanded={open}
              aria-autocomplete="list"
              role="combobox"
              className="min-w-0 flex-1 bg-transparent text-sm text-white placeholder:text-white/45 outline-none caret-[color:var(--music-accent)]"
            />
            {query && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
                className="rf-music-press w-7 h-7 shrink-0 flex items-center justify-center rounded-full text-white/60 hover:text-white"
                aria-label="Clear search"
              >
                <X size={16} />
              </button>
            )}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onSelect("explore")}
              className="rf-music-tooltip-anchor rf-music-press mr-1 flex h-[calc(var(--rf-titlebar-ctl-h)-8px)] shrink-0 items-center gap-1.5 rounded-full bg-white/[0.1] pl-2 pr-3 text-[13px] font-semibold text-white transition-colors hover:bg-white/[0.16]"
              aria-label={exploreTooltip}
              aria-current={exploreActive ? "page" : undefined}
              data-tooltip={exploreTooltip}
              data-tip-anchor="explore"
            >
              <BladeIcon
                name="music-explore"
                size={18}
                className={exploreActive ? "text-[color:var(--music-accent)]" : undefined}
              />
              Explore
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
