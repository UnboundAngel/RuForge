import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { ArrowRight } from "@/components/icons/blade/icons";
import { PageSwap } from "@/components/motion/PageSwap";
import type { MediaFile } from "@/types";
import type { GameRecord } from "../lib/games";
import { gameTagId, type LibraryTag } from "@/lib/libraryTags";
import { useLibraryTags } from "@/lib/libraryTagsStore";
import { gameVideos, videoCountLabel } from "../lib/gamesRoute";
import { useGameDetails, type StoreRef } from "../lib/gameInfo";
import { useArtStore, useGameArt } from "../lib/gameArt";
import { asFiles } from "@/components/library/mixedGridItems";
import type { CreatorGridRenderer } from "@/components/library/CreatorPage";
import { CreatorShelf } from "@/components/library/CreatorShelf";
import { TagRulesPanel } from "@/components/library/tags/TagRulesPanel";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { cn } from "@/lib/utils";
import { GameCover, GameHero } from "./GameArt";
import { GameSearchTab } from "./GameSearchTab";
import { GuidesTab } from "./GuidesTab";
import {
  About,
  AddControls,
  DetailsCard,
  GameControls,
} from "./GameOverviewParts";
import { ScreenshotGallery, StoreLinkButtons } from "./GameStorePanels";
import { storeLinks } from "./gameStoreLinks";
import { publishGameVideoCount, setGameTab, useGamePage, type GamePageTarget } from "./gamePageStore";
import { useGameActions } from "./useGameActions";
import { PlayRecord } from "./ranks/PlayRecord";
import { useGameRanks, useGamesRankStats } from "./ranks/useRanks";

type Props = {
  target: GamePageTarget;
  games: readonly GameRecord[];
  icons: Record<string, string>;
  files: MediaFile[];
  columns: number;
  renderGrid: CreatorGridRenderer;
};

/** One game: store facts up top, then the tab the title strip has picked. */
export function GamePage({ target, games, icons, files, columns, renderGrid }: Props) {
  const tab = useGamePage((s) => s.tab);
  const detectionOn = useRuforgeStore((s) => s.settings.gameDetectionEnabled);
  const { updateGame, removeGame, addGame } = useGameActions();
  const game = target.kind === "game" ? (games.find((g) => g.id === target.id) ?? null) : null;
  const gameId = game?.id ?? null;
  const name = game?.name ?? (target.kind === "add" ? target.draft.name : "");
  const rawStore: StoreRef =
    game != null
      ? { steamAppId: game.steamAppId, xboxProductId: game.xboxProductId }
      : target.kind === "add"
        ? { steamAppId: target.draft.steamAppId, xboxProductId: target.draft.xboxProductId }
        : {};
  const store = useArtStore(gameId, name, rawStore);
  const detailsState = useGameDetails(gameId, store);
  const { details } = detailsState;
  const icon = gameId ? (icons[gameId] ?? null) : null;
  const heroSources = useGameArt(gameId, store).hero;

  const tagIndex = useLibraryTags((s) => s.videos);
  const videos = useMemo(() => (gameId ? gameVideos(files, tagIndex, gameId) : []), [files, tagIndex, gameId]);
  useEffect(() => publishGameVideoCount(videos.length), [videos.length]);
  const steamAppId = game?.steamAppId;
  const rankGames = useMemo(() => (gameId ? [{ id: gameId, steamAppId }] : []), [gameId, steamAppId]);
  const record = useGameRanks(useGamesRankStats(rankGames, files), gameId);

  const targetKey = target.kind === "game" ? target.id : `add:${target.draft.name}`;
  const currentKey = useRef(targetKey);
  currentKey.current = targetKey;

  if (target.kind === "game" && !game) return null;

  const tag: LibraryTag | null = game ? { id: gameTagId(game.id), name: game.name, kind: "game", gameId: game.id } : null;
  const title = details?.name ?? name;
  const side =
    game != null ? (
      <GameControls
        game={game}
        games={games}
        detectionOn={detectionOn}
        onUpdate={(patch) => updateGame(game.id, patch)}
        onRemove={() => removeGame(game)}
      />
    ) : target.kind === "add" ? (
      <AddControls
        draft={target.draft}
        games={games}
        onAdd={addGame}
        isCurrent={() => currentKey.current === targetKey}
      />
    ) : null;

  return (
    <div className="@container/gp pt-16 pb-8">
      <GameBanner
        compact={tab !== "overview" && game != null}
        gameId={gameId}
        store={store}
        heroSources={heroSources}
        icon={icon}
        title={title}
        genres={details?.genres ?? []}
        developer={details?.developers[0] ?? null}
        releaseDate={details?.releaseDate ?? null}
        videoCount={game ? videos.length : null}
        loading={detailsState.loading}
        actions={<StoreLinkButtons links={storeLinks(details)} />}
      />
      <PageSwap swapKey={game ? tab : "overview"} direction="tab">
      {tab === "overview" || !game ? (
        <OverviewTab
          {...detailsState}
          store={store}
          side={side}
          videos={videos}
          columns={columns}
          renderGrid={renderGrid}
          record={
            game && record.loaded ? (
              <PlayRecord row={record.row} ranks={record.ranks} detectionOn={detectionOn} />
            ) : null
          }
        />
      ) : tab === "videos" && tag ? (
        <VideosTab tag={tag} videos={videos} columns={columns} renderGrid={renderGrid} />
      ) : tab === "guides" ? (
        <GuidesTab
          game={{
            id: game.id,
            name: game.name,
            steamAppId: game.steamAppId,
            xboxProductId: game.xboxProductId ?? store.xboxProductId,
            pinnedResource: game.pinnedResource,
          }}
        />
      ) : (
        <GameSearchTab game={game} files={files} columns={columns} />
      )}
      </PageSwap>
    </div>
  );
}

const CONCAVE = "M16 0V16H0A16 16 0 0 0 16 0Z";

/** The creator banner's shape for a game: wide art, the poster seated in its lower left, links in a carved notch. */
function GameBanner({
  gameId,
  store,
  heroSources,
  icon,
  title,
  genres,
  developer,
  releaseDate,
  videoCount,
  loading,
  actions,
  compact,
}: {
  compact: boolean;
  gameId: string | null;
  store: StoreRef;
  heroSources: string[];
  icon: string | null;
  title: string;
  genres: string[];
  developer: string | null;
  releaseDate: string | null;
  videoCount: number | null;
  loading: boolean;
  actions: ReactNode;
}) {
  const meta = [genres.slice(0, 3).join(" · "), developer, releaseDate].filter((s): s is string => Boolean(s));

  return (
    <header className="relative mb-10">
      <div
        className={cn(
          "relative w-full overflow-hidden bg-[color:var(--rf-well-raised)] [clip-path:inset(0_round_24px)]",
          compact ? "h-52 @7xl/gp:h-60" : "aspect-[3.2/1] min-h-64 max-h-[26rem]",
        )}
      >
        <div className="absolute inset-0 [mask-image:linear-gradient(to_top,rgba(0,0,0,0.05)_0%,rgba(0,0,0,0.35)_40%,black_85%)]">
          <GameHero sources={heroSources} icon={icon} />
        </div>
        <div className="absolute inset-x-0 bottom-0 flex items-end gap-5 p-6 pr-72 @7xl/gp:gap-7 @7xl/gp:p-8 @7xl/gp:pr-80">
          <div
            className={cn(
              "shrink-0 rounded-[14px] shadow-[0_12px_32px_rgba(0,0,0,0.55)]",
              compact ? "w-[84px] @7xl/gp:w-[104px]" : "w-[96px] @4xl/gp:w-[118px] @7xl/gp:w-[150px] @7xl/gp:rounded-[16px]",
            )}
          >
            <GameCover
              gameId={gameId ?? undefined}
              store={store}
              icon={icon}
              className={compact ? "[--rf-art-r:14px]" : "[--rf-art-r:14px] @7xl/gp:[--rf-art-r:16px]"}
            />
          </div>
          <div className="min-w-0 flex-1 pb-1">
            <h1
              className={cn(
                "truncate pb-1 font-display leading-none font-extrabold tracking-[-0.02em] text-stone-50",
                compact ? "text-[30px] @7xl/gp:text-[40px]" : "text-[34px] @4xl/gp:text-[44px] @7xl/gp:text-[54px]",
              )}
            >
              {title}
            </h1>
            {meta.length || videoCount != null ? (
              <p className="mt-2 truncate text-sm font-medium text-stone-300/80">
                {meta.map((part, i) => (
                  <span key={part}>
                    {i > 0 ? <span className="px-1.5 text-stone-500">·</span> : null}
                    {part}
                  </span>
                ))}
                {videoCount != null ? (
                  <>
                    {meta.length ? <span className="px-1.5 text-stone-500">·</span> : null}
                    <button
                      type="button"
                      onClick={() => setGameTab("videos")}
                      className="font-semibold text-[color:var(--accent)] transition-opacity hover:opacity-80"
                    >
                      {videoCountLabel(videoCount)}
                    </button>
                  </>
                ) : null}
              </p>
            ) : loading ? (
              <div className="mt-3 h-3.5 w-56 animate-pulse rounded-full bg-white/10" />
            ) : null}
          </div>
        </div>
      </div>
      <div className="absolute bottom-0 right-0 flex min-h-[3.25rem] items-center gap-1.5 rounded-tl-[20px] bg-[color:var(--rf-well)] pl-3 pt-3">
        <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" className="absolute -top-4 right-0 text-[color:var(--rf-well)]">
          <path d={CONCAVE} fill="currentColor" />
        </svg>
        <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" className="absolute bottom-0 -left-4 text-[color:var(--rf-well)]">
          <path d={CONCAVE} fill="currentColor" />
        </svg>
        {actions}
      </div>
    </header>
  );
}

function OverviewTab({
  details,
  loading,
  failed,
  store,
  side,
  videos,
  columns,
  renderGrid,
  record,
}: {
  details: ReturnType<typeof useGameDetails>["details"];
  loading: boolean;
  failed: boolean;
  store: StoreRef;
  side: ReactNode;
  videos: MediaFile[];
  columns: number;
  renderGrid: CreatorGridRenderer;
  record: ReactNode;
}) {
  const hasGallery = loading || (details?.screenshots.length ?? 0) > 0;
  return (
    <div className="flex flex-col gap-14">
      {videos.length > 0 ? (
        <CreatorShelf
          title={
            <>
              <span>Latest videos</span>
              <button
                type="button"
                onClick={() => setGameTab("videos")}
                className="ml-auto flex items-center gap-1.5 text-[12px] font-semibold text-stone-400 transition-colors hover:text-[color:var(--accent)]"
              >
                See all {videos.length}
                <ArrowRight size={13} />
              </button>
            </>
          }
        >
          {renderGrid(asFiles(videos.slice(0, 12)), columns, { shelf: true })}
        </CreatorShelf>
      ) : null}
      <div className="grid grid-cols-1 gap-8 @4xl/gp:grid-cols-[minmax(0,1fr)_300px] @7xl/gp:grid-cols-[minmax(0,1fr)_360px] @7xl/gp:gap-12">
        <div className="min-w-0 space-y-8">
          {hasGallery ? (
            loading ? (
              <div className="aspect-video w-full animate-pulse rounded-[18px] bg-[color:var(--rf-field)]" />
            ) : details ? (
              <ScreenshotGallery details={details} />
            ) : null
          ) : null}
          <About details={details} loading={loading} failed={failed} store={store} />
        </div>
        <div className="grid content-start items-start gap-4 @2xl/gp:grid-cols-2 @4xl/gp:grid-cols-1 @7xl/gp:gap-5">
          {side}
          <DetailsCard details={details} loading={loading} />
        </div>
      </div>
      {record}
    </div>
  );
}

function VideosTab({
  tag,
  videos,
  columns,
  renderGrid,
}: {
  tag: LibraryTag;
  videos: MediaFile[];
  columns: number;
  renderGrid: CreatorGridRenderer;
}) {
  return (
    <div>
      <TagRulesPanel tag={tag} />
      {videos.length ? (
        renderGrid(asFiles(videos), columns)
      ) : (
        <div className="py-20 text-center">
          <p className="text-sm font-medium text-stone-400">no {tag.name} videos yet</p>
          <p className="mt-1.5 text-xs font-medium text-stone-600">
            add a rule above, or right-click a video and pick Tags
          </p>
        </div>
      )}
    </div>
  );
}