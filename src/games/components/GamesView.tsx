import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { motion, useReducedMotion } from "motion/react";
import { exitTransition, motionDuration, pageTransition } from "@/lib/overlayMotion";
import { PageSwap, type SwapDirection } from "@/components/motion/PageSwap";
import type { MediaFile } from "@/types";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useGameIcons } from "../hooks/useGameIcons";
import { galleryScrollChromeAmount } from "@/lib/galleryScrollChrome";
import { getPlaybackThumbnailBar } from "@/playbackStorage";
import { VideoCard, type ThumbnailBar } from "@/components/library/LibraryVideoCard";
import type { CreatorGridRenderer } from "@/components/library/CreatorPage";
import { GRID_GAP_PX, useGridColumns } from "@/components/library/useGridColumns";
import { libraryPathKey, useTaggableFiles, useVideoCardActions } from "@/components/library/useVideoCardActions";
import { FeedVideoCard } from "@/components/library/FeedVideoCard";
import { closeGamePage, useGamePage } from "./gamePageStore";
import { GamePage } from "./GamePage";
import { GamesHome } from "./GamesHome";

const NO_BAR: ThumbnailBar = { show: false, widthPct: 0, completed: false };

/** The Games rail view: the games home, or one game's page over it. */
export function GamesView() {
  const reduce = useReducedMotion();
  const games = useRuforgeStore((s) => s.settings.games);
  const ensureGalleryOnViewMount = useRuforgeStore((s) => s.ensureGalleryOnViewMount);
  const setGalleryScrollChrome = useRuforgeStore((s) => s.setGalleryScrollChrome);
  const setGalleryActiveMenu = useRuforgeStore((s) => s.setGalleryActiveMenu);
  const icons = useGameIcons();
  const page = useGamePage((s) => s.page);
  const nonce = useGamePage((s) => s.nonce);
  const files = useTaggableFiles();
  const actions = useVideoCardActions();
  const { ref: gridMeasureRef, columns } = useGridColumns<HTMLDivElement>();

  const scrollRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef(0);
  const pushedRef = useRef(Number.NaN);
  const homeScrollTopRef = useRef(0);
  const pageKey = page ? `${nonce}` : null;
  const mountedIsPageRef = useRef<boolean | null>(null);
  const direction: SwapDirection = pageKey ? "forward" : mountedIsPageRef.current ? "back" : "tab";

  useEffect(() => {
    void ensureGalleryOnViewMount();
  }, [ensureGalleryOnViewMount]);

  const applyChrome = useCallback(
    (amount: number) => {
      const header = headerRef.current;
      if (header) {
        const opacity = 1 - amount;
        header.style.opacity = String(opacity);
        header.style.transform = amount > 0 ? `translateY(${-amount * 12}px)` : "";
        header.style.pointerEvents = opacity < 0.05 ? "none" : "";
      }
      const quantized = Math.round(amount * 50) / 50;
      if (quantized === pushedRef.current) return;
      pushedRef.current = quantized;
      setGalleryScrollChrome(quantized);
    },
    [setGalleryScrollChrome],
  );

  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (!useGamePage.getState().page) homeScrollTopRef.current = el.scrollTop;
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      applyChrome(galleryScrollChromeAmount(el.scrollTop));
    });
  }, [applyChrome]);

  // Runs when the incoming page mounts, so the outgoing page never jumps.
  const onEnter = useCallback(
    (key: string) => {
      const isPage = key !== "home";
      const first = mountedIsPageRef.current === null;
      mountedIsPageRef.current = isPage;
      const el = scrollRef.current;
      if (!el || first) return;
      el.scrollTop = isPage ? 0 : homeScrollTopRef.current;
      applyChrome(galleryScrollChromeAmount(el.scrollTop));
    },
    [applyChrome],
  );

  useLayoutEffect(() => {
    applyChrome(galleryScrollChromeAmount(scrollRef.current?.scrollTop ?? 0));
  }, [applyChrome]);

  useEffect(
    () => () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      setGalleryScrollChrome(0);
    },
    [setGalleryScrollChrome],
  );

  useEffect(() => {
    if (!page) return;
    const onMouseBack = (e: MouseEvent) => {
      if (e.button !== 3) return;
      e.preventDefault();
      closeGamePage();
    };
    window.addEventListener("mouseup", onMouseBack);
    return () => window.removeEventListener("mouseup", onMouseBack);
  }, [page]);

  const renderGrid: CreatorGridRenderer = (items, cols = columns, opts) => (
    <div
      className="grid gap-x-4 gap-y-10"
      style={
        opts?.shelf
          ? { gridAutoFlow: "column", gridAutoColumns: `calc((100% - ${(cols - 1) * GRID_GAP_PX}px) / ${cols})` }
          : { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }
      }
    >
      {items.map((item) =>
        item.kind === "feed" ? (
          <FeedVideoCard key={`feed-${item.video.videoId}`} video={item.video} opensInExplorer={opts?.feedOpensInExplorer} />
        ) : (
          <GameVideoCard key={item.file.path} file={item.file} actions={actions} />
        ),
      )}
    </div>
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12, transition: exitTransition(reduce, pageTransition) }}
      transition={motionDuration(reduce, pageTransition)}
      className="flex h-full flex-col"
      onClick={() => setGalleryActiveMenu(null)}
    >
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="@container/games flex-1 overflow-y-auto px-6 pb-32 xl:px-10 rf-scrollbar"
      >
        <div ref={gridMeasureRef}>
          <PageSwap swapKey={page ? `page-${pageKey}` : "home"} direction={direction} onEnter={onEnter}>
            {page ? (
              <GamePage
                target={page}
                games={games}
                icons={icons}
                files={files}
                columns={columns}
                renderGrid={renderGrid}
              />
            ) : (
              <GamesHome
                games={games}
                icons={icons}
                files={files}
                columns={columns}
                renderGrid={renderGrid}
                headerRef={headerRef}
              />
            )}
          </PageSwap>
        </div>
      </div>
      {actions.saveModal}
    </motion.div>
  );
}

function GameVideoCard({ file, actions }: { file: MediaFile; actions: ReturnType<typeof useVideoCardActions> }) {
  const bar = useMemo(() => getPlaybackThumbnailBar(file.path, file.duration), [file.path, file.duration]);
  return (
    <VideoCard
      file={file}
      progressBar={bar.show ? bar : NO_BAR}
      onDelete={actions.onDelete}
      onExtract={actions.onExtract}
      onToggleWatchLater={actions.onToggleWatchLater}
      inWatchLater={actions.watchLaterPaths.has(libraryPathKey(file.path))}
    />
  );
}
