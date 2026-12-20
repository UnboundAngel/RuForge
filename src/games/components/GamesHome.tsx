import { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { Gamepad2, Plus } from "lucide-react";
import type { MediaFile } from "@/types";
import { draftMatchesGame, type GameRecord } from "../lib/games";
import { useLibraryTags } from "@/lib/libraryTagsStore";
import { gameVideoCounts, gamesByRecentVideo, latestGameVideos, videoCountLabel } from "../lib/gamesRoute";
import { useArtStore, useGameArt } from "../lib/gameArt";
import { cn } from "@/lib/utils";
import { asFiles } from "@/components/library/mixedGridItems";
import type { CreatorGridRenderer } from "@/components/library/CreatorPage";
import { CreatorShelf } from "@/components/library/CreatorShelf";
import { SectionTitle } from "@/components/library/LibraryHome";
import { HoverMarqueeText } from "@/components/music/HoverMarqueeText";
import { AddGameModal } from "./AddGameModal";
import { GameCover, GameHero, PosterButton, RaisedHoverShell } from "./GameArt";
import { hoverTitleClass } from "./hoverTitleClass";
import { openAddGamePage, openGamePage, useGamePage } from "./gamePageStore";
import { RankBoard } from "./ranks/RankBoard";
import { useGamesRankStats, useGlobalRanks } from "./ranks/useRanks";

type Props = {
  games: readonly GameRecord[];
  icons: Record<string, string>;
  files: MediaFile[];
  columns: number;
  renderGrid: CreatorGridRenderer;
  headerRef: React.Ref<HTMLDivElement>;
};

/** Your games and what you saved for them: recent games, newest videos, then the whole shelf. */
export function GamesHome({ games, icons, files, columns, renderGrid, headerRef }: Props) {
  const [searchOpen, setSearchOpen] = useState(false);
  const tagIndex = useLibraryTags((s) => s.videos);
  const counts = useMemo(() => gameVideoCounts(files, tagIndex), [files, tagIndex]);
  const gameIds = useMemo(() => games.map((g) => g.id), [games]);
  const latest = useMemo(
    () => latestGameVideos(files, tagIndex, gameIds, columns * 2),
    [files, tagIndex, gameIds, columns],
  );
  const recent = useMemo(
    () => gamesByRecentVideo(games, files, tagIndex).filter((g) => (counts.get(g.id) ?? 0) > 0).slice(0, 3),
    [games, files, tagIndex, counts],
  );
  const ranks = useGlobalRanks(useGamesRankStats(games, files));
  const allGamesRef = useRef<HTMLElement>(null);
  const reveal = useGamePage((s) => s.revealAllGames);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!reveal) return;
    // One frame lets the measured grid columns settle the shelf heights above the section.
    const raf = requestAnimationFrame(() => {
      allGamesRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      useGamePage.setState({ revealAllGames: false });
    });
    return () => cancelAnimationFrame(raf);
  }, [reveal, reduce]);
  const totalVideos = useMemo(() => {
    let n = 0;
    for (const c of counts.values()) n += c;
    return n;
  }, [counts]);

  const addButton = (
    <button
      type="button"
      onClick={() => setSearchOpen(true)}
      className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-[color:var(--accent)] pl-3.5 pr-4.5 text-[13px] font-bold text-[color:var(--rf-on-accent)] transition-transform duration-150 hover:brightness-110 active:scale-[0.97]"
    >
      <Plus size={16} strokeWidth={2.75} />
      Add game
    </button>
  );

  return (
    <>
      <div ref={headerRef} className="flex items-end justify-between gap-6 pt-16 pb-8">
        <div className="min-w-0">
          <h1 className="text-3xl font-black tracking-tight text-stone-50">Games</h1>
          <div className="mt-1.5 flex items-center gap-3">
            <p className="text-sm font-medium text-stone-400">
              {games.length
                ? `${games.length} game${games.length === 1 ? "" : "s"} · ${totalVideos} tagged video${totalVideos === 1 ? "" : "s"}`
                : "Your games, their videos and guides."}
            </p>
            {games.length ? <RankBoard ranks={ranks} className="-my-1.5" /> : null}
          </div>
        </div>
        {games.length ? addButton : null}
      </div>

      {games.length === 0 ? (
        <EmptyGames addButton={addButton} />
      ) : (
        <div className="flex flex-col gap-14">
          {recent.length > 0 ? (
            <section>
              <SectionTitle>Recent games</SectionTitle>
              <div
                className={cn(
                  "grid gap-4",
                  recent.length === 1 ? "grid-cols-1 @3xl/games:grid-cols-2" : "grid-cols-1 @3xl/games:grid-cols-2 @6xl/games:grid-cols-3",
                )}
              >
                {recent.map((g) => (
                  <RecentGameCard key={g.id} game={g} icon={icons[g.id] ?? null} count={counts.get(g.id) ?? 0} />
                ))}
              </div>
            </section>
          ) : null}

          {latest.length > 0 ? (
            <CreatorShelf title="New in your games">
              {renderGrid(asFiles(latest), columns, { shelf: true })}
            </CreatorShelf>
          ) : (
            <NoVideosYet />
          )}

          <section ref={allGamesRef} className="scroll-mt-8">
            <SectionTitle>All games</SectionTitle>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-5 gap-y-8 @7xl/games:grid-cols-[repeat(auto-fill,minmax(180px,1fr))]">
              {games.map((game) => (
                <PosterButton
                  key={game.id}
                  onClick={() => openGamePage(game.id)}
                  poster={
                    <GameCover
                      gameId={game.id}
                      name={game.name}
                      store={{ steamAppId: game.steamAppId, xboxProductId: game.xboxProductId }}
                      icon={icons[game.id] ?? null}
                      className="bg-[color:var(--rf-field)] [--rf-art-r:16px]"
                    />
                  }
                  title={<HoverMarqueeText text={game.name} />}
                  meta={videoCountLabel(counts.get(game.id) ?? 0)}
                />
              ))}
              <PosterButton
                onClick={() => setSearchOpen(true)}
                poster={
                  <span className="flex aspect-[2/3] items-center justify-center rounded-[16px] bg-[color:var(--rf-field)] text-stone-500 transition-colors group-hover:text-[color:var(--accent)] group-focus-visible:text-[color:var(--accent)]">
                    <Plus size={30} strokeWidth={2.25} />
                  </span>
                }
                title="Add game"
                meta="Search Steam and the Microsoft Store"
              />
            </div>
          </section>
        </div>
      )}

      <AddGameModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onChoose={(draft) => {
          setSearchOpen(false);
          const existing = games.find((g) => draftMatchesGame(draft, g));
          if (existing) openGamePage(existing.id);
          else openAddGamePage(draft);
        }}
      />
    </>
  );
}

/** Wide art card for a game with fresh videos, like a launcher's recent row. */
function RecentGameCard({ game, icon, count }: { game: GameRecord; icon: string | null; count: number }) {
  const store = useArtStore(game.id, game.name, { steamAppId: game.steamAppId, xboxProductId: game.xboxProductId });
  const { hero } = useGameArt(game.id, store);
  return (
    <button
      type="button"
      onClick={() => openGamePage(game.id)}
      className="group relative z-0 text-left outline-none hover:z-20 focus-visible:z-20"
    >
      <RaisedHoverShell className="rounded-[26px]" />
      <div className="rf-art-clip relative aspect-[2.4/1] bg-[color:var(--rf-field)] [--rf-art-r:18px]">
        <div className="absolute inset-0 transition-[filter] duration-200 group-hover:brightness-110">
          <GameHero sources={hero} icon={icon} />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex items-end gap-3 p-4">
          {icon ? (
            <img src={icon} alt="" draggable={false} className="h-9 w-9 shrink-0 rounded-[10px] object-contain shadow-[0_4px_12px_rgba(0,0,0,0.5)]" />
          ) : (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-black/50 text-stone-300">
              <Gamepad2 size={18} />
            </span>
          )}
          <div className="min-w-0">
            <p className={cn("truncate text-[16px] font-bold transition-colors duration-150", hoverTitleClass(undefined))}>
              {game.name}
            </p>
            <p className="text-[12px] font-medium text-stone-300/80">{videoCountLabel(count)}</p>
          </div>
        </div>
      </div>
    </button>
  );
}

function NoVideosYet() {
  return (
    <section className="flex items-center gap-4 rounded-[20px] bg-[color:var(--rf-well-raised)] px-5 py-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-[color:color-mix(in_srgb,var(--accent),transparent_86%)] text-[color:var(--accent)]">
        <Gamepad2 size={20} />
      </span>
      <div className="min-w-0">
        <p className="text-[14px] font-semibold text-stone-100">No game videos yet</p>
        <p className="text-[12px] font-medium text-stone-500">
          Download a video with a game in the title and it lands on that game's page. Open a game to tune its rules.
        </p>
      </div>
    </section>
  );
}

function EmptyGames({ addButton }: { addButton: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center py-28 text-center">
      <span className="flex h-20 w-20 items-center justify-center rounded-[24px] bg-[color:color-mix(in_srgb,var(--accent),transparent_86%)] text-[color:var(--accent)]">
        <Gamepad2 size={36} strokeWidth={1.75} />
      </span>
      <p className="mt-6 text-[17px] font-bold text-stone-100">no games here yet</p>
      <p className="mt-1.5 max-w-sm text-[13px] font-medium text-stone-500">
        Add one and its videos, auto-tag rules and guides gather in one spot.
      </p>
      <div className="mt-6">{addButton}</div>
    </div>
  );
}
