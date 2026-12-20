import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import "./styles.css";
import { SessionGate } from "./components/SessionGate";
import { setClock } from "./playbackClock";
import { Intros } from "./components/IntroSheet";
import { readRecent } from "./history";
import { usePlayMemory } from "./playMemory";
import { flushProgressQueue } from "./sideData";
import { isSaved, onNotice, useOfflineState } from "./offlineStore";
import { askPersistentStorage } from "./storage";
import { HomeTab } from "./components/HomeTab";
import { LibraryTab } from "./components/library/LibraryTab";
import { SearchView } from "./components/search/SearchView";
import { AnimatePresence, m } from "motion/react";
import { PageStack } from "./components/PageStack";
import { TabPane } from "./components/TabPane";
import { useSwipeOpen, useTabPager } from "./motion";
import { useSideMenu } from "./motion/sideMenu";
import { Sidebar } from "./components/sidebar/Sidebar";
import { DockNotes } from "./components/DockNotes";
import { NowPlayingBar } from "./components/NowPlayingBar";
import { PlayerSheet } from "./components/PlayerSheet";
import { QueueSheet } from "./components/QueueSheet";
import { TabBar } from "./components/TabBar";
import { PullRing } from "./components/PullToRefresh";
import { useElementHeight } from "./viewport";
import { artUrl } from "./components/LazyThumb";
import { useSheetTint } from "./artColor";
import { savedChip, savedTab, useNavMemory } from "./navMemory";
import { artistGroups, artistKeyOf, isAudio, type StackPage } from "./library";
import { useDrawerFeed } from "./components/sidebar/useDrawerFeed";
import { useSleepTimer } from "./components/sidebar/sleepTimer";
import { pcName } from "./components/sidebar/pcName";
import { useLockedRoot } from "./hooks/useLockedRoot";
import { useCatalog } from "./hooks/useCatalog";
import { useMediaEvents } from "./hooks/useMediaEvents";
import { usePlayback } from "./hooks/usePlayback";
import { usePlayerPrefs } from "./hooks/usePlayerPrefs";
import { usePlaylistNav } from "./hooks/usePlaylistNav";
import { postProgress } from "./api";
import { playsHere } from "./playback";
import { useMediaSession, useSpaceToggle } from "./mediaSession";
import { shuffled } from "./queueOrder";
import { useFlash, useQueueAdds } from "./queueAdd";
import { LIB_SORT_KEY, readLS, writeLS } from "./playerPrefs";
import {
  type CompanionItem,
  type HomeChip,
  type LibrarySort,
  type Tab,
  TAB_ORDER,
} from "./types";

const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const;

export default function App() {
  const [notice, flash] = useFlash();
  const { session, setSession, items, refreshing, offlineMode, offlineModeRef, catalogAt, etagRef, loadLibrary, pull, pickOffline } =
    useCatalog(flash);
  const [tab, setTab] = useState<Tab>(savedTab);
  const [homeChip, setHomeChip] = useState<HomeChip>(savedChip);
  const [libSort, setLibSortState] = useState<LibrarySort>(() => {
    const v = readLS(LIB_SORT_KEY, "recent");
    return v === "title" || v === "artist" ? v : "recent";
  });
  const [stack, setStack] = useState<StackPage[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>(readRecent);
  const [query, setQuery] = useState("");
  const [playerOpen, setPlayerOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [playContext, setPlayContext] = useState("Your library");
  const [shuffle, setShuffleState] = useState(false);
  const unshuffledRef = useRef<CompanionItem[] | null>(null);
  const shuffleRef = useRef(false);
  const [trackDir, setTrackDir] = useState(1);

  const miniRef = useRef<HTMLDivElement>(null);
  const scrollRefs = useRef<Record<Tab, HTMLDivElement | null>>({ home: null, search: null, library: null });

  useEffect(() => onNotice(flash), [flash]);

  useEffect(() => {
    askPersistentStorage();
    const flush = () => void flushProgressQueue(postProgress);
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, []);

  const playback = usePlayback({ offlineModeRef, shuffleRef, unshuffledRef, setPlayContext, setRecentIds, setPlayerOpen });
  const {
    audioRef,
    videoRef,
    activeId,
    activeIdRef,
    activeKind,
    playlist,
    setPlaylist,
    paused,
    setPaused,
    buffering,
    duration,
    sbSegments,
    spriteCount,
    playbackError,
    getMediaElement,
    playItem,
  } = playback;
  const playsHereCb = useCallback((item: CompanionItem) => playsHere(item), []);

  const openQueue = useCallback(() => setQueueOpen(true), []);
  useQueueAdds({ activeId, setPlaylist, unshuffledRef, playItem, flash, openQueue });

  const setShuffle = useCallback((on: boolean) => {
    shuffleRef.current = on;
    setShuffleState(on);
    const id = activeIdRef.current;
    if (on) {
      unshuffledRef.current = playlist;
      const current = playlist.find((i) => i.id === id);
      const rest = shuffled(playlist.filter((i) => i.id !== id));
      setPlaylist(current ? [current, ...rest] : rest);
    } else {
      const original = unshuffledRef.current;
      unshuffledRef.current = null;
      if (original) setPlaylist(original);
    }
  }, [playlist, activeIdRef, setPlaylist]);

  const { hasNext, hasPrev, upNext, skipNext, skipPrev, skipNextRef, skipPrevRef } = usePlaylistNav({ flash, offlineModeRef, setTrackDir, playback });

  const togglePlay = useCallback(() => {
    const el = getMediaElement();
    const restored = el?.currentSrc ? null : playlist.find((i) => i.id === activeIdRef.current);
    if (restored) void playItem(restored, playlist);
    if (!el?.currentSrc) return;
    if (el.paused) void el.play().catch(() => {});
    else el.pause();
  }, [getMediaElement, playItem, playlist, activeIdRef]);

  const seek = useCallback((t: number) => {
    const el = getMediaElement();
    if (el) el.currentTime = t;
    setClock(t);
  }, [getMediaElement]);

  const mediaProps = useMediaEvents({ items, etagRef, setSession, skipNextRef, playback });
  const { loop, setLoop, speed, changeSpeed, sbEnabled, setSbEnabled, activeSbSegment, skipSbSegment } =
    usePlayerPrefs({ activeId, sbSegments, getMediaElement });

  const activeItem = items.find((i) => i.id === activeId) ?? null;

  useMediaSession({ activeItem, paused, duration, speed, getMediaElement, seek, skipNextRef, skipPrevRef });

  const { saved: savedIds, pending: pendingSaves, failed: failedSaves } = useOfflineState();
  useEffect(() => {
    const urls = items.filter((i) => i.hasThumb && savedIds.has(i.id)).map((i) => artUrl(i.id, i.thumbV));
    navigator.serviceWorker?.controller?.postMessage({ type: "art-pins", urls });
  }, [items, savedIds]);

  useSpaceToggle(togglePlay);
  const tint = useSheetTint(activeItem);

  // The pill and the pages ride the pager's page value, so a tab change never waits on this render.
  const pager = useTabPager(TAB_ORDER, tab, (t) => { setStack([]); setTab(t); }, stack.length === 0);
  // Home is the first tab, so a rightward swipe there has no tab to page to; it opens the menu instead.
  const menu = useSideMenu(tab === "home" && stack.length === 0 && !playerOpen);
  const surface = useSwipeOpen(menu.wrap(pager.handlers));
  const onTab = (next: Tab) => {
    if (next === tab && stack.length === 0) scrollRefs.current[next]?.scrollTo({ top: 0, behavior: "smooth" });
    setStack([]);
    pager.select(next);
  };

  const stackKey = useNavMemory(tab, homeChip, stack, items, setStack);
  const prime = useCallback((item: CompanionItem, list: CompanionItem[], ctx: string) => {
    if (offlineModeRef.current && !isSaved(item.id)) return;
    setPlayContext(ctx);
    void playItem(item, list, undefined, true);
  }, [playItem, offlineModeRef]);
  usePlayMemory({ items, activeId, playlist, context: playContext, media: getMediaElement, prime });
  const openPage = useCallback((page: StackPage) => setStack((s) => [...s, page]), []);
  const popPage = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const changeLibSort = useCallback((s: LibrarySort) => {
    setLibSortState(s);
    writeLS(LIB_SORT_KEY, s);
  }, []);
  const openSearch = useCallback(() => {
    setStack([]);
    setTab("search");
  }, []);
  const drawer = useDrawerFeed(items, savedIds, recentIds);
  const sleep = useSleepTimer(getMediaElement);
  const openArtistOf = useCallback(
    (item: CompanionItem) => {
      const key = artistKeyOf(item);
      const group = artistGroups(items.filter((i) => isAudio(i) && playsHere(i))).find((g) => g.key === `artist:${key}`);
      if (group) openPage(group);
    },
    [items, openPage],
  );

  const [dockRef, dockH] = useElementHeight<HTMLElement>(session);
  const shellShownRef = useRef(false);

  useLockedRoot(session === "paired");

  const playFrom = useCallback(
    (item: CompanionItem, list: CompanionItem[], context: string) => {
      setTrackDir(1);
      void playItem(item, list, context);
    },
    [playItem],
  );

  const shuffleFrom = useCallback(
    (list: CompanionItem[], context: string) => {
      const pick = list[Math.floor(Math.random() * list.length)];
      if (!pick) return;
      if (!shuffleRef.current) setShuffle(true);
      shuffleRef.current = true;
      void playItem(pick, list, context);
    },
    [playItem, setShuffle],
  );

  // Once the shell has shown, a lost session overlays the gate instead of unmounting it, so
  // tabs, scroll and player state survive re-pairing.
  if (session === "paired") shellShownRef.current = true;
  const gated = session !== "paired";
  const gate = gated ? <SessionGate session={session} reload={loadLibrary} /> : null;
  if (gated && !shellShownRef.current) return gate;

  const view = (id: Tab) => ({ id, current: tab, pager, scrollRefs });

  const videoMode = (tab === "home" && homeChip === "videos") || (tab === "library" && stack[stack.length - 1] === "videos");
  const shellStyle = {
    "--dock-h": `${dockH}px`,
    ...(tint ? { "--art-deep": tint.deep, "--art-mini": tint.mini } : {}),
  } as CSSProperties;

  return (
    <>
    <div className="ph-root" inert={gated} aria-hidden={gated || undefined}>
    <Sidebar
      menu={menu}
      offline={offlineMode}
      onOffline={pickOffline}
      counts={drawer.counts}
      recent={drawer.recent}
      sleep={sleep}
      onOpen={openPage}
      player={{ activeId, playsHere: playsHereCb, onPlay: playFrom }}
    />
    <m.div className="ph-shell" data-mode={videoMode ? "videos" : "music"} style={{ ...shellStyle, x: menu.x }}>
      <audio ref={audioRef} preload="metadata" {...mediaProps("audio")} />

      <main className="ph-main" {...surface}>
        <TabPane {...view("home")}>
          <HomeTab
            items={items}
            recentIds={recentIds}
            chip={homeChip}
            activeId={activeId}
            paused={paused}
            refreshing={refreshing}
            playsHere={playsHereCb}
            onChip={setHomeChip}
            onSearch={openSearch}
            onMenu={menu.show}
            onPlay={playFrom}
            onToggle={togglePlay}
            onOpen={openPage}
          />
        </TabPane>
        <TabPane {...view("search")}>
          <SearchView
            items={items}
            query={query}
            recentIds={recentIds}
            activeId={activeId}
            playsHere={playsHereCb}
            onQuery={setQuery}
            onPlay={playFrom}
            onOpen={openPage}
          />
        </TabPane>
        <TabPane {...view("library")}>
          <LibraryTab
            items={items}
            activeId={activeId}
            playsHere={playsHereCb}
            onSearch={openSearch}
            onPlay={playFrom}
            onOpen={openPage}
          />
        </TabPane>
        <PageStack
          key={stackKey}
          panels={{ pcName: pcName(), offline: offlineMode, onOffline: pickOffline, sleep }}
          stack={stack}
          items={items}
          activeId={activeId}
          paused={paused}
          libSort={libSort}
          playsHere={playsHereCb}
          onLibSort={changeLibSort}
          onBack={popPage}
          onOpen={openPage}
          onOpenArtist={openArtistOf}
          onPlay={playFrom}
          onShuffle={shuffleFrom}
          onTogglePlay={togglePlay}
        />
      </main>

      <span className="ph-statusfade" aria-hidden />
      <PullRing ringRef={pull.ringRef} phase={pull.phase} />
      <span className="ph-scrim" aria-hidden />

      <footer className="ph-dock" ref={dockRef} data-docked={activeItem ? "" : undefined}>
        <span className="ph-dock-plate" aria-hidden />
        <DockNotes
          offline={offlineMode}
          catalogAt={catalogAt}
          savedCount={savedIds.size}
          notice={notice}
          pendingSaves={pendingSaves}
          failedCount={failedSaves.size}
          error={playerOpen ? null : playbackError}
        />
        <AnimatePresence initial={false}>
          {activeItem ? (
            <NowPlayingBar
              key="mini"
              item={activeItem}
              paused={paused}
              buffering={buffering}
              duration={duration}
              hasNext={hasNext}
              direction={trackDir}
              onOpen={() => setPlayerOpen(true)}
              onTogglePlay={togglePlay}
              onNext={skipNext}
              onPrev={skipPrev}
              cardRef={miniRef}
            />
          ) : null}
        </AnimatePresence>
        <TabBar tab={tab} onTab={onTab} pager={pager} />
      </footer>

      <PlayerSheet
        open={playerOpen && activeItem !== null}
        item={activeItem}
        kind={activeKind}
        context={playContext}
        direction={trackDir}
        videoRef={videoRef}
        originRef={miniRef}
        videoProps={mediaProps("video")}
        paused={paused}
        buffering={buffering}
        duration={duration}
        loop={loop}
        shuffle={shuffle}
        speed={speed}
        speeds={PLAYBACK_SPEEDS}
        sbEnabled={sbEnabled}
        sbSegments={sbSegments}
        spriteCount={spriteCount}
        activeSbSegment={activeSbSegment}
        hasPrev={hasPrev}
        hasNext={hasNext}
        upNext={upNext}
        error={playbackError}
        onClose={() => setPlayerOpen(false)}
        onTogglePlay={togglePlay}
        onPrev={skipPrev}
        onNext={skipNext}
        onSeek={seek}
        onLoop={setLoop}
        onShuffle={setShuffle}
        onSpeed={changeSpeed}
        onSbEnabled={setSbEnabled}
        onSkipSegment={skipSbSegment}
        onOpenQueue={openQueue}
        onPlayQueued={(next) => {
          setTrackDir(1);
          void playItem(next, playlist);
        }}
      />

      <Intros />
      <QueueSheet
        open={queueOpen}
        playlist={playlist}
        activeId={activeId}
        onPlay={(item) => void playItem(item, playlist)}
        onClose={() => setQueueOpen(false)}
      />
    </m.div>
    </div>
    {gate ? <div className="ph-gate-overlay">{gate}</div> : null}
    </>
  );
}
