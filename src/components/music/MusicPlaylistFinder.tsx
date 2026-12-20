import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MediaFile } from "@/types";
import { filterTracksByQuery } from "./musicPlaylists";
import { FinderSearch } from "./finder/FinderSearch";
import { recommendForPlaylist } from "./musicPlaylistRecommend";
import { type OutsideTrack, fileVideoId } from "./musicOutsideRecommend";
import { usePinWhileListGrows } from "./usePinWhileListGrows";
import {
  FOLLOW_UP_COUNT,
  type ShelfItem,
  layoutShelf,
  shelfKey,
  shelfKeys,
  similarLibrarySongs,
} from "./musicShelfFollowUps";
import {
  currentHiddenMatcher,
  hideShelfArtist,
  hideShelfSong,
  makeHiddenMatcher,
  unhideArtist,
  unhideSong,
  useHiddenRecommendations,
} from "./musicHiddenRecommendations";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { CardShelf, SectionTitle } from "./MusicRecommendedShelf";
import { MusicHiddenRecommendationsButton } from "./MusicHiddenRecommendationsButton";
import { useMusicPreviewBridge } from "./musicPreviewHooks";
import { fetchSimilarOutside, useOutsideRecommendations } from "./useMusicOutsideRecommendations";

type Props = {
  /** Outside songs are downloaded into this playlist. */
  playlistId: string;
  libraryTracks: MediaFile[];
  /** Songs already in the playlist; recommendations are drawn from these. */
  playlistTracks: MediaFile[];
  inPlaylist: (path: string) => boolean;
  onAdd: (file: MediaFile) => void;
  /** Empty playlists open straight into search, with library picks underneath. */
  prominent: boolean;
  /** Off while the header title is in edit mode so the rename input keeps focus. */
  autoFocus: boolean;
};

const RECOMMEND_COUNT = 10;
/** YouTube Music songs appended after the library cards. */
const OUTSIDE_COUNT = 6;
const NO_FOLLOW_UPS: ReadonlyMap<string, ShelfItem[]> = new Map();
const NO_KEYS: ReadonlySet<string> = new Set();
/** Longest an added card waits on its YouTube Music radio before stepping aside. */
const FOLLOW_UP_HOLD_MS = 6000;

const localItem = (file: MediaFile): ShelfItem => ({ kind: "local", file });
const outsideItem = (track: OutsideTrack): ShelfItem => ({ kind: "outside", track });

const TEXT_ACTION =
  "rf-music-press-soft flex items-center gap-1.5 h-8 px-1 text-sm font-bold text-white/60 transition-colors hover:text-white";
const VIEW_FADE = { duration: 0.15, ease: "easeOut" } as const;

/**
 * Spotify's block under a playlist: "Recommended" songs with Add and Refresh,
 * and a "Find more" search. Rows share the tracklist's padding so the columns line up.
 */
export function MusicPlaylistFinder({
  playlistId,
  libraryTracks,
  playlistTracks,
  inPlaylist,
  onAdd,
  prominent,
  autoFocus,
}: Props) {
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [round, setRound] = useState(0);
  useMusicPreviewBridge();

  const hiddenState = useHiddenRecommendations();
  const isHidden = useMemo(() => makeHiddenMatcher(hiddenState), [hiddenState]);
  const isHiddenRef = useRef(isHidden);
  isHiddenRef.current = isHidden;
  const visibleLibrary = useCallback(
    (tracks: MediaFile[]) => tracks.filter((t) => !isHiddenRef.current(localItem(t))),
    [],
  );

  // Rank once per library change or Refresh, not per add or hide: either re-weights the ranking,
  // and re-ranking then would reshuffle every card. Those songs just drop out and a spare slides in.
  const playlistRef = useRef(playlistTracks);
  playlistRef.current = playlistTracks;
  const pool = useMemo(
    () => recommendForPlaylist(visibleLibrary(libraryTracks), playlistRef.current, round, RECOMMEND_COUNT * 2),
    [libraryTracks, round, visibleLibrary],
  );
  const recommended = useMemo(
    () => pool.filter((t) => !inPlaylist(t.path) && !isHidden(localItem(t))).slice(0, RECOMMEND_COUNT),
    [pool, inPlaylist, isHidden],
  );

  // YouTube Music is asked only once the shelf scrolls into view, and seeds follow the same
  // "rank per library change or Refresh" rule so adding a song doesn't refetch.
  const sectionRef = useRef<HTMLElement>(null);
  const [onScreen, setOnScreen] = useState(false);
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || onScreen) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setOnScreen(true);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [onScreen, libraryTracks.length]);
  usePinWhileListGrows(sectionRef, playlistTracks.length);
  const hasPlaylistTracks = playlistTracks.length > 0;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const seedTracks = useMemo(() => playlistRef.current, [libraryTracks, round, hasPlaylistTracks]);
  const excludeOutside = useCallback((t: OutsideTrack) => isHidden(outsideItem(t)), [isHidden]);
  const outside = useOutsideRecommendations({
    playlistTracks: seedTracks,
    library: libraryTracks,
    round,
    count: OUTSIDE_COUNT,
    active: onScreen && !prominent,
    exclude: excludeOutside,
  });

  // Refresh helps when the library holds more candidates than one page shows, or YouTube Music can deal more.
  const canRefresh = libraryTracks.length - playlistTracks.length > RECOMMEND_COUNT || outside.available;

  // The shelf holds still while you add: added cards keep their slot (so what they bring in lands
  // beside them) and YouTube Music's first deal stays put while its downloads land.
  // An add can rebuild the library list, and re-ranking then drops the added card and its follow-ups.
  const [localDealt, setLocalDealt] = useState<{ round: number; pool: MediaFile[] }>({ round: -1, pool: [] });
  useEffect(() => {
    if (pool.length > 0 && localDealt.round !== round) setLocalDealt({ round, pool });
  }, [pool, round, localDealt.round]);
  const localBase = useMemo(() => {
    const dealt = localDealt.round === round ? localDealt.pool : pool;
    const inLibrary = new Set(libraryTracks.map((t) => t.path));
    const out: MediaFile[] = [];
    let shown = 0;
    for (const t of dealt) {
      if (!inLibrary.has(t.path)) continue;
      if (shown >= RECOMMEND_COUNT) break;
      out.push(t);
      if (!inPlaylist(t.path)) shown++;
    }
    return out;
  }, [localDealt, round, pool, libraryTracks, inPlaylist]);
  const [outsideDealt, setOutsideDealt] = useState<{ round: number; tracks: OutsideTrack[] }>({ round: -1, tracks: [] });
  useEffect(() => {
    if (outside.tracks.length > 0 && outsideDealt.round !== round) setOutsideDealt({ round, tracks: outside.tracks });
  }, [outside.tracks, round, outsideDealt.round]);
  const outsideBase = !outside.available ? [] : outsideDealt.round === round ? outsideDealt.tracks : outside.tracks;
  const base = useMemo<ShelfItem[]>(
    () => [...localBase.map(localItem), ...outsideBase.map(outsideItem)],
    [localBase, outsideBase],
  );

  // Spotify: adding a card slips two similar songs in right behind it. Refresh starts over.
  const [followState, setFollowState] = useState<{ round: number; map: ReadonlyMap<string, ShelfItem[]> }>({
    round,
    map: NO_FOLLOW_UPS,
  });
  const followUps = followState.round === round ? followState.map : NO_FOLLOW_UPS;
  // An added card holds its slot while its similar songs load, so the swap happens once instead of in two jumps.
  const [holding, setHolding] = useState<ReadonlySet<string>>(() => new Set());
  const baseRef = useRef(base);
  baseRef.current = base;
  const roundRef = useRef(round);
  roundRef.current = round;
  /** `extra` caps how many new cards join the anchor; by default it fills up to FOLLOW_UP_COUNT. */
  const appendFollowUps = useCallback((anchor: string, items: ShelfItem[], forRound: number, extra?: number) => {
    if (roundRef.current !== forRound || items.length === 0) return;
    const hidden = currentHiddenMatcher();
    setFollowState((prev) => {
      const map = new Map(prev.round === forRound ? prev.map : NO_FOLLOW_UPS);
      const taken = shelfKeys(baseRef.current, map);
      const have = map.get(anchor) ?? [];
      const room = extra ?? FOLLOW_UP_COUNT - have.length;
      const fresh = items.filter((i) => !taken.has(shelfKey(i)) && !hidden(i)).slice(0, room);
      if (fresh.length === 0) return prev;
      map.set(anchor, [...have, ...fresh]);
      return { round: forRound, map };
    });
  }, []);

  const bringSimilar = (item: ShelfItem) => {
    const anchor = shelfKey(item);
    const forRound = round;
    const taken = shelfKeys(base, followUps);
    // Library songs by the same artist or album first; the song's YouTube Music radio tops up the rest.
    const local =
      item.kind === "local"
        ? similarLibrarySongs(item.file, visibleLibrary(libraryTracks), (path) => taken.has(path) || inPlaylist(path)).map(
            localItem,
          )
        : [];
    appendFollowUps(anchor, local, forRound);
    if (local.length >= FOLLOW_UP_COUNT || !playlistId) return;
    const videoId = item.kind === "local" ? fileVideoId(item.file) : item.track.videoId;
    if (!videoId) return;
    const holdKey = `${forRound}:${anchor}`;
    setHolding((prev) => new Set(prev).add(holdKey));
    const release = () =>
      setHolding((prev) => {
        if (!prev.has(holdKey)) return prev;
        const next = new Set(prev);
        next.delete(holdKey);
        return next;
      });
    // A slow radio must not pin the added card forever; late results still slide in when they come.
    const cap = window.setTimeout(release, FOLLOW_UP_HOLD_MS);
    void fetchSimilarOutside(videoId, libraryTracks).then((tracks) => {
      appendFollowUps(anchor, tracks.map(outsideItem), forRound);
      window.clearTimeout(cap);
      release();
    });
  };

  const ownedVideoIds = useMemo(() => {
    const ids = new Set<string>();
    for (const t of libraryTracks) {
      const id = fileVideoId(t);
      if (id) ids.add(id);
    }
    return ids;
  }, [libraryTracks]);
  const shelfItems = useMemo(
    () =>
      layoutShelf(
        base,
        followUps,
        (item) =>
          isHidden(item) ||
          (!holding.has(`${round}:${shelfKey(item)}`) &&
            (item.kind === "local" ? inPlaylist(item.file.path) : ownedVideoIds.has(item.track.videoId))),
      ),
    [base, followUps, inPlaylist, ownedVideoIds, holding, round, isHidden],
  );

  // Hidden cards grow back in on Undo, while the spare that took their slot collapses.
  const [hiddenNow, setHiddenNow] = useState<{ round: number; keys: ReadonlySet<string> }>({ round, keys: NO_KEYS });
  const grownKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const items of followUps.values()) for (const i of items) keys.add(shelfKey(i));
    if (hiddenNow.round === round) for (const k of hiddenNow.keys) keys.add(k);
    return keys;
  }, [followUps, hiddenNow, round]);

  const hideCard = (item: ShelfItem, scope: "song" | "artist") => {
    const song = scope === "song" ? hideShelfSong(item) : null;
    const artist = scope === "artist" ? hideShelfArtist(item) : null;
    if (!song && !artist) return;
    const hidden = currentHiddenMatcher();
    const victims = shelfItems.filter(hidden);
    setHiddenNow((prev) => {
      const keys = new Set(prev.round === round ? prev.keys : NO_KEYS);
      for (const v of victims) keys.add(shelfKey(v));
      return { round, keys };
    });

    // The spare takes the hidden card's slot, so nothing else on the shelf moves.
    if (!prominent) {
      const taken = shelfKeys(base, followUps);
      const dealt = localDealt.round === round ? localDealt.pool : pool;
      const moreLocal = recommendForPlaylist(visibleLibrary(libraryTracks), playlistRef.current, round, RECOMMEND_COUNT * 4);
      const localSpares = [...dealt, ...moreLocal]
        .map(localItem)
        .filter((i) => i.kind === "local" && !taken.has(shelfKey(i)) && !inPlaylist(i.file.path) && !hidden(i));
      const outsideSpares = outside.pool
        .map(outsideItem)
        .filter((i) => i.kind === "outside" && !taken.has(shelfKey(i)) && !ownedVideoIds.has(i.track.videoId) && !hidden(i));
      for (const v of victims) {
        const spares = v.kind === "local" ? [...localSpares, ...outsideSpares] : [...outsideSpares, ...localSpares];
        appendFollowUps(shelfKey(v), spares, round, 1);
      }
    }

    if (song) {
      useRuforgeStore.getState().notify("Hidden from recommendations", "info", { label: "Undo", run: () => unhideSong(song.id) });
    } else if (artist) {
      useRuforgeStore.getState().notify(`Songs by ${artist.name} won't be recommended`, "info", {
        label: "Undo",
        run: () => unhideArtist(artist.key),
      });
    }
  };

  const hasShelf = shelfItems.length > 0 || outside.loading;
  const results = useMemo(() => filterTracksByQuery(libraryTracks, query), [libraryTracks, query]);

  const searchOpen = prominent || searching;
  const closeSearch = () => {
    setSearching(false);
    setQuery("");
  };

  if (libraryTracks.length === 0) return null;

  return (
    <section ref={sectionRef} className={cn("@container px-4", prominent ? "mt-2 pb-10" : "mt-14 pb-3")}>
      <div className={cn(!prominent && "rf-music-shelf-shade rounded-[1.75rem] pt-7 px-2 pb-1")}>
        <AnimatePresence mode="wait" initial={false}>
          {searchOpen ? (
            <motion.div
              key="search"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={VIEW_FADE}
            >
              <FinderSearch
                query={query}
                onQueryChange={setQuery}
                results={results}
                recommendedItems={recommended.map(localItem)}
                prominent={prominent}
                autoFocus={autoFocus || searching}
                onClose={closeSearch}
                inPlaylist={inPlaylist}
                onAdd={onAdd}
                onHide={hideCard}
              />
            </motion.div>
          ) : (
            <motion.div
              key="recommended"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={VIEW_FADE}
            >
              {hasShelf ? (
                <CardShelf
                  listKey={round}
                  title="Recommended"
                  subtitle="Based on what's in this playlist"
                  items={shelfItems}
                  grownKeys={grownKeys}
                  onAdd={(file) => {
                    onAdd(file);
                    bringSimilar(localItem(file));
                  }}
                  onOutsideAdd={(track) => bringSimilar(outsideItem(track))}
                  onHide={hideCard}
                  outsideLoading={outside.loading}
                  playlistId={playlistId}
                  actions={
                    <>
                      <MusicHiddenRecommendationsButton />
                      <button type="button" onClick={() => setSearching(true)} className={TEXT_ACTION}>
                        Find more
                      </button>
                    </>
                  }
                  footer={
                    canRefresh && (
                      <button
                        type="button"
                        onClick={() => setRound((r) => r + 1)}
                        className="rf-music-press-soft flex shrink-0 items-center gap-1 font-semibold text-white/60 transition-colors hover:text-white before:mr-1 before:content-['·'] before:text-white/40"
                        aria-label="Refresh recommendations"
                      >
                        {/* RefreshCw is symmetric at 180 degrees, so a half turn reads as a full refresh. */}
                        <motion.span
                          className="flex"
                          initial={false}
                          animate={{ rotate: round * 180 }}
                          transition={{ duration: 0.3, ease: "easeOut" }}
                        >
                          <RefreshCw size={13} aria-hidden />
                        </motion.span>
                        Refresh
                      </button>
                    )
                  }
                />
              ) : (
                <div className="flex items-start justify-between gap-4">
                  <SectionTitle title="Recommended" subtitle="Every song in your library is already here." />
                  <div className="mr-4 flex shrink-0 items-center gap-3">
                    <MusicHiddenRecommendationsButton />
                    <button type="button" onClick={() => setSearching(true)} className={TEXT_ACTION}>
                      Find more
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}

