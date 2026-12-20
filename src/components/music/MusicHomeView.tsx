import {
  memo,
  useMemo,
  useRef,
  useState,
  useEffect,
  useCallback,
  type Dispatch,
  type SetStateAction,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { MediaFile } from "@/types";
import { PageSwap } from "@/components/motion/PageSwap";
import { MusicChapterSlot } from "./chapter/MusicChapterSlot";
import { useChapterVisible } from "./chapter/musicChapterSession";
import { MusicHomeSkeleton } from "./MusicHomeSkeleton";
import { useMusicLibraryTracks } from "./useMusicPlaylists";
import { MusicRowContextMenu, type MusicRowContextMenuState } from "./MusicRowContextMenu";
import { MusicHomeSearchEmpty } from "./MusicHomeSearchEmpty";
import { HomeFilterPill } from "./home/HomeFilterPill";
import { HOME_FILTERS, type HomeFilter } from "./home/homeFilters";
import { useHomeShelves, type HomeAlbum, type HomeArtist } from "./home/useHomeShelves";
import { resolveLikedFiles } from "./musicLikedTracks";
import { LikedSongsCard } from "./LikedSongsCover";
import { MusicQuickPicksGrid } from "./MusicQuickPicksGrid";
import { MusicAlbumCard } from "./MusicAlbumCard";
import { MusicArtistPill } from "./MusicArtistPill";
import { MusicShelf } from "./MusicShelf";
import { MUSIC_SHELF_GAP_HOME_PX } from "./musicShelfGaps";
import { MusicHomeRecentSection } from "./MusicHomeRecentSection";
import { MusicHomeMixes } from "./MusicHomeMixes";
import { musicQueueSource, type MusicQueueSource } from "./musicQueueSource";
import { cn } from "@/lib/utils";
import { useContainerVars, type ContainerSize } from "@/hooks/useContainerQuery";
import type { PlayHistoryEntry } from "./musicPlayHistory";

/** The old `px-5 @2xl/home:px-8 @5xl/home:px-12`, as a variable so a breakpoint never re-renders the shelves. */
const homePadVars = (cq: (size: ContainerSize) => boolean) => ({
  "--home-pad-x": `calc(var(--spacing) * ${cq("5xl") ? 12 : cq("2xl") ? 8 : 5})`,
});
const HOME_PAD_X = "px-(--home-pad-x)";

type MusicHomeViewProps = {
  onPlayFile: (
    file: MediaFile,
    playlist?: MediaFile[],
    source?: MusicQueueSource | null,
    opts?: { shuffle?: boolean },
  ) => void;
  onOpenArtist: (artistKey: string) => void;
  onOpenAlbum: (artistKey: string, albumKey: string) => void;
  onSearchYoutubeMusic?: (query: string) => void;
  historyEntries?: PlayHistoryEntry[];
  /** Leave room for the collapsed right-panel hover rail. */
  reserveRightMiniPanel?: boolean;
};

export function MusicHomeView({
  onPlayFile,
  onOpenArtist,
  onOpenAlbum,
  onSearchYoutubeMusic,
  historyEntries = [],
  reserveRightMiniPanel = true,
}: MusicHomeViewProps) {
  const galleryLoading = useRuforgeStore((s) => s.galleryLoading);
  const openMusicLiked = useRuforgeStore((s) => s.openMusicLiked);
  const musicLikedKeys = useRuforgeStore((s) => s.musicLikedKeys);

  const [activeFilter, setActiveFilter] = useState<HomeFilter>("all");
  const [headerCompact, setHeaderCompact] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const compactSentinelRef = useRef<HTMLDivElement>(null);
  const quickPicksSource = useMemo(() => musicQueueSource("quick_picks", "Quick picks"), []);
  const [menu, setMenu] = useState<MusicRowContextMenuState | null>(null);

  const syncHeaderCompact = useCallback(() => {
    const scroller = scrollRef.current;
    const sentinel = compactSentinelRef.current;
    let y = scroller?.scrollTop ?? 0;
    if (sentinel && headerRef.current) {
      y = Math.max(
        y,
        headerRef.current.getBoundingClientRect().bottom - sentinel.getBoundingClientRect().top,
      );
    }
    setHeaderCompact((prev) => {
      if (!prev && y > 44) return true;
      if (prev && y < 10) return false;
      return prev;
    });
  }, []);

  const tracks = useMusicLibraryTracks();
  const homeScrollReady = tracks.length > 0;
  useContainerVars(scrollRef, homeScrollReady, homePadVars);

  useEffect(() => {
    if (!homeScrollReady) {
      setHeaderCompact(false);
      return;
    }
    // Measuring inside the mount commit forces layout of the whole home view before its first
    // paint; a frame later the layout is already done.
    const firstSync = requestAnimationFrame(syncHeaderCompact);
    // Captured scrolls include every shelf, panel and nav list; only the home scroller moves the header.
    const onDocScroll = (e: Event) => {
      if (e.target === scrollRef.current) syncHeaderCompact();
    };
    document.addEventListener("scroll", onDocScroll, { passive: true, capture: true });
    return () => {
      cancelAnimationFrame(firstSync);
      document.removeEventListener("scroll", onDocScroll, true);
    };
  }, [homeScrollReady, syncHeaderCompact]);

  // Filter & search tracks in real-time
  const filteredTracks = useMemo(() => {
    let result = tracks;

    // 1. Filter by category chip
    if (activeFilter !== "all") {
      result = result.filter((t) => {
        const name = t.name.toLowerCase();
        const artist = (t.artist ?? t.albumArtist ?? "").toLowerCase();
        const album = (t.album ?? "").toLowerCase();

        if (activeFilter === "relax") {
          const relaxWords = ["lofi", "chill", "sleep", "relax", "dream", "ambient", "simple", "calm", "soft"];
          return relaxWords.some(w => name.includes(w) || artist.includes(w) || album.includes(w));
        }
        if (activeFilter === "focus") {
          const focusWords = ["jazz", "ambience", "study", "work", "beats", "homework", "coffee shop", "focus", "piano", "instrumental"];
          return focusWords.some(w => name.includes(w) || artist.includes(w) || album.includes(w));
        }
        return true;
      });
    }

    return result;
  }, [tracks, activeFilter]);

  const likedTracks = useMemo(() => resolveLikedFiles(filteredTracks), [filteredTracks, musicLikedKeys]);

  const { quickPicks, albums, artists } = useHomeShelves(filteredTracks);
  const chapterVisible = useChapterVisible(historyEntries.length > 0);

  if (galleryLoading && tracks.length === 0) {
    return <MusicHomeSkeleton />;
  }

  if (tracks.length === 0) {
    return (
      <PageSwap swapKey={chapterVisible ? "chapter" : "empty"} className="h-full">
      {chapterVisible ? (
        <div className="flex h-full items-center justify-center overflow-y-auto px-6 rf-scrollbar">
          <MusicChapterSlot tracks={tracks} hasHistory={historyEntries.length > 0} onPlayFile={onPlayFile} className="w-full max-w-2xl" />
        </div>
      ) : (
      <div className="flex flex-col items-center justify-center h-full gap-4" style={{ color: "var(--music-text-muted)" }}>
        <svg width="64" height="64" viewBox="0 0 24 24" fill="currentColor" style={{ opacity: 0.3 }}>
          <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z" />
        </svg>
        <div className="text-center">
          <p className="text-base font-medium mb-1" style={{ color: "var(--music-text-secondary)" }}>No music in your library</p>
          <p className="text-sm">Use the Explore tab to download music, or add a folder in Settings.</p>
        </div>
      </div>
      )}
      </PageSwap>
    );
  }

  return (
    <div
      ref={scrollRef}
      onScroll={syncHeaderCompact}
      className="absolute inset-0 overflow-y-auto overflow-x-hidden rf-scrollbar min-h-0"
      style={{ background: "var(--music-surface)" }}
    >
      <header
        ref={headerRef}
        className={cn(
          "sticky top-0 z-40 flex h-16 items-center gap-4 pl-8 min-w-0 bg-transparent",
          reserveRightMiniPanel
            ? "pr-[calc(var(--music-sidebar-collapsed-width)+1.25rem)]"
            : "pr-8",
        )}
      >
        <div
          className={cn(
            "flex items-center shrink-0 gap-1 transition-[background,padding,gap] duration-300 ease-out",
            headerCompact ? "rounded-full bg-[var(--music-surface-raised)] p-1 shadow-[0_2px_8px_rgb(0_0_0_/_0.38),0_0_0_1px_rgb(255_255_255_/_0.06)]" : "gap-2",
          )}
        >
          {HOME_FILTERS.map((filter) => (
            <HomeFilterPill
              key={filter.id}
              filter={filter}
              isActive={activeFilter === filter.id}
              compact={headerCompact}
              onSelect={() => setActiveFilter(filter.id)}
            />
          ))}
        </div>
      </header>
      <div ref={compactSentinelRef} className="h-0 w-full overflow-hidden pointer-events-none" aria-hidden />

      <MusicChapterSlot
        tracks={tracks}
        hasHistory={historyEntries.length > 0}
        onPlayFile={onPlayFile}
        className={cn(HOME_PAD_X, "pt-4")}
      />

      <MusicHomeBody
        filteredTracks={filteredTracks}
        activeFilter={activeFilter}
        setActiveFilter={setActiveFilter}
        quickPicks={quickPicks}
        quickPicksSource={quickPicksSource}
        likedTracks={likedTracks}
        artists={artists}
        albums={albums}
        historyEntries={historyEntries}
        menu={menu}
        setMenu={setMenu}
        openMusicLiked={openMusicLiked}
        onPlayFile={onPlayFile}
        onOpenArtist={onOpenArtist}
        onOpenAlbum={onOpenAlbum}
        onSearchYoutubeMusic={onSearchYoutubeMusic}
      />
      <MusicRowContextMenu menu={menu} onClose={() => setMenu(null)} />
    </div>
  );
}

type MusicHomeBodyProps = Pick<
  MusicHomeViewProps,
  "onPlayFile" | "onOpenArtist" | "onOpenAlbum" | "onSearchYoutubeMusic"
> & {
  filteredTracks: MediaFile[];
  activeFilter: HomeFilter;
  setActiveFilter: (filter: HomeFilter) => void;
  quickPicks: MediaFile[];
  quickPicksSource: MusicQueueSource;
  likedTracks: MediaFile[];
  artists: HomeArtist[];
  albums: HomeAlbum[];
  historyEntries: PlayHistoryEntry[];
  menu: MusicRowContextMenuState | null;
  setMenu: Dispatch<SetStateAction<MusicRowContextMenuState | null>>;
  openMusicLiked: () => void;
};

/** Memo: the header re-renders on panel toggles and compact flips; every shelf below it does not need to. */
const MusicHomeBody = memo(function MusicHomeBody({
  filteredTracks,
  activeFilter,
  setActiveFilter,
  quickPicks,
  quickPicksSource,
  likedTracks,
  artists,
  albums,
  historyEntries,
  menu,
  setMenu,
  openMusicLiked,
  onPlayFile,
  onOpenArtist,
  onOpenAlbum,
  onSearchYoutubeMusic,
}: MusicHomeBodyProps) {
  return filteredTracks.length === 0 ? (
          <MusicHomeSearchEmpty
            searchQuery=""
            activeFilter={activeFilter}
            onClear={() => setActiveFilter("all")}
            onSearchYoutubeMusic={onSearchYoutubeMusic}
          />
        ) : (
          <div className={cn("flex flex-col gap-12 pt-8 pb-16 w-full min-w-0", HOME_PAD_X)}>
            {/* Quick picks — only as many as fit (max 4×3) */}
            {quickPicks.length > 0 && (
              <MusicQuickPicksGrid
                files={quickPicks}
                onPlay={(file) => onPlayFile(file, quickPicks, quickPicksSource)}
                menuOpenPath={
                  menu?.context.kind === "song" ? menu.context.file.path : null
                }
                onContextMenu={(file, e) => setMenu({
                  context: { kind: "song", file },
                  x: e.clientX,
                  y: e.clientY,
                  onPlay: () => onPlayFile(file, quickPicks, quickPicksSource),
                })}
              />
            )}

            <AnimatePresence initial={false}>
              {likedTracks.length > 0 && activeFilter === "all" && (
                <motion.section
                  key="home-liked-songs"
                  className="w-full min-w-0"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                >
                  <div className="flex items-end justify-between mb-4 gap-4">
                    <h2 className="text-2xl font-bold tracking-tight" style={{ color: "var(--music-text-primary)" }}>
                      Liked Songs
                    </h2>
                    <button
                      type="button"
                      onClick={() => openMusicLiked()}
                      className="text-xs font-medium shrink-0 hover:underline"
                      style={{ color: "var(--music-text-secondary)" }}
                    >
                      See all
                    </button>
                  </div>
                  <LikedSongsCard files={likedTracks} onClick={() => openMusicLiked()} />
                </motion.section>
              )}
            </AnimatePresence>

            {activeFilter === "all" && <MusicHomeMixes tracks={filteredTracks} onPlayFile={onPlayFile} />}
            {artists.length > 0 && (
              <MusicShelf title="Artists" gap={MUSIC_SHELF_GAP_HOME_PX}>
                {artists.map((a) => (
                  <MusicArtistPill
                    key={a.key}
                    artist={a.display}
                    tracks={a.tracks}
                    cover={a.cover}
                    onClick={() => onOpenArtist(a.key)}
                    onContextMenu={(e) => {
                      const artistTracks = a.tracks;
                      setMenu({
                        context: { kind: "artist", artistKey: a.key, displayName: a.display },
                        x: e.clientX,
                        y: e.clientY,
                        onPlay: artistTracks.length > 0
                          ? () => onPlayFile(
                              artistTracks[0],
                              artistTracks,
                              musicQueueSource("artist", a.display),
                            )
                          : undefined,
                      });
                    }}
                  />
                ))}
              </MusicShelf>
            )}

            {albums.length > 0 && (
              <MusicShelf title="Albums" gap={MUSIC_SHELF_GAP_HOME_PX}>
                {albums.map((a) => (
                  <MusicAlbumCard
                    key={`${a.artistKey}::${a.albumKey}`}
                    title={a.album}
                    subtitle={a.artist}
                    covers={a.covers}
                    tracks={a.tracks}
                    onClick={() => onOpenAlbum(a.artistKey, a.albumKey)}
                    onContextMenu={(e) => setMenu({
                      context: { kind: "album", artistKey: a.artistKey, albumKey: a.albumKey, displayName: a.album, artistName: a.artist },
                      x: e.clientX,
                      y: e.clientY,
                      onPlay: a.tracks.length > 0
                        ? () => onPlayFile(
                            a.tracks[0],
                            a.tracks,
                            musicQueueSource("album", a.album),
                          )
                        : undefined,
                    })}
                  />
                ))}
              </MusicShelf>
            )}

            {activeFilter === "all" && (
              <MusicHomeRecentSection
                tracks={filteredTracks}
                historyEntries={historyEntries}
                quickPicks={quickPicks}
                onPlayFile={onPlayFile}
                onOpenAlbum={onOpenAlbum}
                onPlayQuickPicks={() => {
                  if (quickPicks[0]) {
                    onPlayFile(quickPicks[0], quickPicks, musicQueueSource("quick_picks", "Quick picks"));
                  }
                }}
                setMenu={setMenu}
                menu={menu}
              />
            )}
          </div>
        );
});
