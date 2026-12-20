import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowUpRight, CloudOff, Loader2, RotateCcw, Search, SearchX } from "lucide-react";
import type { MediaFile } from "@/types";
import type { FeedVideo } from "@/components/library/youtubeFeed";
import { FeedVideoCard } from "@/components/library/FeedVideoCard";
import { downloadFeedVideo } from "@/components/library/downloadFeedVideo";
import { SectionTitle } from "@/components/library/LibraryHome";
import { fileVideoId } from "@/components/music/musicOutsideRecommend";
import { gameVideoSearch } from "../lib/gameVideos";
import { IDLE, NET_LOADING, loadShelves, patchSearch, useGameSearch, type NetShelf } from "./search/gameSearchStore";
import { addPendingGameTag } from "../lib/pendingGameTags";
import { openUrlInExplorer } from "@/watchlist/watchlistActions";
import { useWatchlistStore } from "@/watchlist/watchlistStore";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { cn } from "@/lib/utils";
import { dedupeShelves, followedForGame, newShelfTitle } from "./gameSearchShelves";

const SHELF_PREVIEW = 8;

const FIELD_ROW =
  "group flex h-12 min-w-0 flex-1 items-center gap-3 rounded-[14px] bg-[color:var(--rf-field)] pl-4 pr-1.5 outline-2 -outline-offset-2 outline-transparent transition-[outline-color,background-color] duration-150 hover:bg-[color:var(--rf-field-raised)] focus-within:outline-[color:var(--accent)]";

export function GameSearchTab({
  game,
  files,
  columns,
}: {
  game: { id: string; name: string };
  files: MediaFile[];
  columns: number;
}) {
  const draft = useGameSearch((s) => (s.gameId === game.id ? s.draft : ""));
  const ran = useGameSearch((s) => (s.gameId === game.id ? s.ran : null));
  const state = useGameSearch((s) => (s.gameId === game.id ? s.state : IDLE));
  const guides = useGameSearch((s) => (s.gameId === game.id ? s.guides : NET_LOADING));
  const newThisWeek = useGameSearch((s) => (s.gameId === game.id ? s.newThisWeek : NET_LOADING));
  const shelvesGameId = useGameSearch((s) => (s.gameId === game.id ? s.shelvesGameId : null));
  const uploads = useWatchlistStore((s) => s.snapshot?.uploads);
  const seq = useRef(0);

  const libraryIds = useMemo(() => {
    const ids = new Set<string>();
    for (const f of files) {
      const id = fileVideoId(f);
      if (id) ids.add(id);
    }
    return ids;
  }, [files]);

  const followed = useMemo(() => followedForGame(uploads ?? [], game.name), [uploads, game.name]);

  useEffect(() => {
    if (shelvesGameId === game.id) return;
    loadShelves(game.id, game.name);
  }, [game.id, game.name, shelvesGameId]);

  const run = useCallback(
    async (query: string) => {
      const id = ++seq.current;
      patchSearch(game.id, { ran: query, state: { status: "loading" } });
      try {
        const results = await gameVideoSearch(game.name, query);
        if (id !== seq.current || useGameSearch.getState().gameId !== game.id) return;
        patchSearch(game.id, { state: { status: "ready", results } });
      } catch (e) {
        if (id !== seq.current || useGameSearch.getState().gameId !== game.id) return;
        console.error("game_video_search failed", e);
        patchSearch(game.id, { state: { status: "failed", error: String(e) } });
      }
    },
    [game.id, game.name],
  );

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void run(draft.trim());
  };

  const onDraftChange = (value: string) => {
    if (value === "") {
      patchSearch(game.id, { draft: "", ran: null, state: IDLE });
      return;
    }
    patchSearch(game.id, { draft: value });
  };

  const download = useCallback(
    (video: FeedVideo) => {
      addPendingGameTag(video.videoId, game.id);
      downloadFeedVideo(video);
    },
    [game.id],
  );

  const continueInYouTube = () => {
    const q = [game.name, draft.trim()].filter(Boolean).join(" ");
    useRuforgeStore.getState().setExplorerGameScope({ gameId: game.id });
    void openUrlInExplorer(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`);
  };

  const loading = state.status === "loading";
  const showShelves = state.status === "idle";

  return (
    <div className="min-w-0">
      <div className="mb-9">
        <h2 className="text-2xl font-bold tracking-tight text-stone-50">Find videos</h2>
        <p className="mt-1 text-[13px] font-medium text-stone-500">
          Searches YouTube for {game.name}. Downloads land in this game's videos.
        </p>
      </div>

      <div className="mb-10 flex flex-wrap items-center gap-2.5">
        <form onSubmit={onSubmit} className={FIELD_ROW} role="search">
          <Search
            size={18}
            strokeWidth={2.25}
            className="shrink-0 text-stone-500 transition-colors duration-150 group-focus-within:text-[color:var(--accent)]"
          />
          <input
            type="text"
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            placeholder={`Guides, boss fights, speedruns for ${game.name}`}
            spellCheck={false}
            autoComplete="off"
            aria-label={`Search YouTube for ${game.name} videos`}
            className="h-full min-w-0 flex-1 bg-transparent text-[15px] font-semibold text-stone-100 outline-none placeholder:font-medium placeholder:text-stone-600"
          />
          <button
            type="submit"
            disabled={loading}
            className="flex h-9 shrink-0 items-center gap-2 rounded-[10px] bg-[color:var(--accent)] px-4 text-[13px] font-bold text-[color:var(--rf-on-accent)] transition-[filter,transform] duration-150 hover:brightness-110 active:scale-[0.97] disabled:opacity-70"
          >
            {loading ? <Loader2 size={14} strokeWidth={2.75} className="animate-spin" /> : null}
            Search
          </button>
        </form>
        <button
          type="button"
          onClick={continueInYouTube}
          data-tooltip="Opens this search in Explorer"
          className="flex h-12 shrink-0 items-center gap-2 rounded-[14px] bg-[color:var(--rf-field)] px-4 text-[13px] font-bold text-stone-200 transition-colors hover:bg-[color:var(--rf-field-hover)] hover:text-stone-50 active:scale-[0.97]"
        >
          Continue in YouTube
          <ArrowUpRight size={15} strokeWidth={2.5} />
        </button>
      </div>

      {showShelves ? (
        <SearchShelves
          guides={guides}
          newThisWeek={newThisWeek}
          followed={followed}
          hasWatchlist={uploads != null}
          columns={columns}
          libraryIds={libraryIds}
          onDownload={download}
          onRetry={() => loadShelves(game.id, game.name, true)}
        />
      ) : state.status === "loading" ? (
        <SearchSkeleton columns={columns} />
      ) : state.status === "failed" ? (
        <SearchFailed onRetry={() => void run(ran ?? "")} />
      ) : state.status === "ready" ? (
        state.results.length ? (
          <div className="grid gap-x-4 gap-y-10" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
            {state.results.map((v) => (
              <FeedVideoCard key={v.videoId} video={v} inLibrary={libraryIds.has(v.videoId)} onDownload={download} />
            ))}
          </div>
        ) : (
          <NoResults query={[game.name, ran].filter(Boolean).join(" ")} />
        )
      ) : null}
    </div>
  );
}

function SearchShelves({
  guides,
  newThisWeek,
  followed,
  hasWatchlist,
  columns,
  libraryIds,
  onDownload,
  onRetry,
}: {
  guides: NetShelf;
  newThisWeek: NetShelf;
  followed: FeedVideo[];
  hasWatchlist: boolean;
  columns: number;
  libraryIds: ReadonlySet<string>;
  onDownload: (video: FeedVideo) => void;
  onRetry: () => void;
}) {
  const followedShelf = hasWatchlist ? followed : [];
  const deduped = useMemo(
    () =>
      dedupeShelves([
        { id: "guides" as const, items: guides.status === "failed" ? [] : guides.items },
        { id: "new" as const, items: newThisWeek.status === "failed" ? [] : newThisWeek.items },
        { id: "followed" as const, items: followedShelf },
      ]),
    [guides, newThisWeek, followedShelf],
  );

  const byId = Object.fromEntries(deduped.map((s) => [s.id, s.items])) as Record<
    "guides" | "new" | "followed",
    FeedVideo[]
  >;

  const guidesPending = guides.status === "loading" && guides.items.length === 0;
  const newPending = newThisWeek.status === "loading" && newThisWeek.items.length === 0;
  const guidesFailed = guides.status === "failed";
  const newFailed = newThisWeek.status === "failed";
  const showGuides = !guidesFailed && (guidesPending || byId.guides.length > 0);
  const showNew = !newFailed && (newPending || byId.new.length > 0);
  const showFollowed = byId.followed.length > 0;

  const anyVisible = showGuides || showNew || showFollowed;
  const allNetworkFailed = guidesFailed && newFailed;
  const followedEmpty = !showFollowed;

  if (allNetworkFailed && followedEmpty && !anyVisible) {
    return <SearchFailed onRetry={onRetry} />;
  }

  if (!anyVisible && (guidesPending || newPending)) {
    return <ShelvesSkeleton columns={columns} />;
  }

  return (
    <div className="flex flex-col gap-11">
      {showGuides ? (
        guidesPending ? (
          <ShelfSkeletonBlock columns={columns} />
        ) : (
          <VideoShelf
            title="Popular guides"
            items={byId.guides}
            columns={columns}
            libraryIds={libraryIds}
            onDownload={onDownload}
          />
        )
      ) : null}
      {showNew ? (
        newPending ? (
          <ShelfSkeletonBlock columns={columns} />
        ) : (
          <VideoShelf
            title={newShelfTitle(byId.new)}
            items={byId.new}
            columns={columns}
            libraryIds={libraryIds}
            onDownload={onDownload}
          />
        )
      ) : null}
      {showFollowed ? (
        <VideoShelf
          title="From channels you follow"
          items={byId.followed}
          columns={columns}
          libraryIds={libraryIds}
          onDownload={onDownload}
        />
      ) : null}
    </div>
  );
}

function VideoShelf({
  title,
  items,
  columns,
  libraryIds,
  onDownload,
}: {
  title: string;
  items: FeedVideo[];
  columns: number;
  libraryIds: ReadonlySet<string>;
  onDownload: (video: FeedVideo) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? items : items.slice(0, SHELF_PREVIEW);
  const more = items.length > SHELF_PREVIEW;

  return (
    <section>
      <SectionTitle>
        <span className="flex items-baseline gap-3">
          {title}
          <span className="text-[13px] font-semibold tabular-nums text-stone-600">{items.length}</span>
        </span>
        {more ? (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="ml-auto text-[12px] font-semibold text-stone-400 transition-colors hover:text-[color:var(--accent)]"
          >
            {expanded ? "Show less" : "Show more"}
          </button>
        ) : null}
      </SectionTitle>
      <div className="grid gap-x-4 gap-y-10" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {visible.map((v) => (
          <FeedVideoCard key={v.videoId} video={v} inLibrary={libraryIds.has(v.videoId)} onDownload={onDownload} />
        ))}
      </div>
    </section>
  );
}

function CenterNote({
  icon,
  line,
  sub,
  children,
}: {
  icon: typeof Search;
  line: string;
  sub: string;
  children?: ReactNode;
}) {
  const Icon = icon;
  return (
    <div className="flex flex-col items-center py-24 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-[20px] bg-[color:var(--rf-well-raised)] text-stone-400">
        <Icon size={26} />
      </span>
      <p className="mt-5 text-[15px] font-semibold text-stone-200">{line}</p>
      <p className="mt-1.5 max-w-sm text-[13px] font-medium text-stone-500">{sub}</p>
      {children}
    </div>
  );
}

function NoResults({ query }: { query: string }) {
  return (
    <CenterNote
      icon={SearchX}
      line="nothing came back for that one"
      sub={`No videos matched "${query}". Try fewer words, or continue the search in YouTube.`}
    />
  );
}

function SearchFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <CenterNote icon={CloudOff} line="Couldn't search YouTube" sub="YouTube didn't answer. Check your connection and try again.">
      <button
        type="button"
        onClick={onRetry}
        className="mt-6 flex h-10 items-center gap-2 rounded-[12px] bg-[color:var(--rf-field)] px-4 text-[13px] font-bold text-stone-100 transition-colors hover:bg-[color:var(--rf-field-hover)] active:scale-[0.97]"
      >
        <RotateCcw size={14} strokeWidth={2.5} />
        Try again
      </button>
    </CenterNote>
  );
}

function SearchSkeleton({ columns }: { columns: number }) {
  return (
    <div
      aria-hidden
      className="grid gap-x-4 gap-y-10"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: columns * 2 }, (_, i) => (
        <SkeletonCard key={i} odd={i % 2 === 1} />
      ))}
    </div>
  );
}

function ShelvesSkeleton({ columns }: { columns: number }) {
  return (
    <div aria-hidden className="flex flex-col gap-11">
      <ShelfSkeletonBlock columns={columns} />
      <ShelfSkeletonBlock columns={columns} />
    </div>
  );
}

function ShelfSkeletonBlock({ columns }: { columns: number }) {
  return (
    <div aria-hidden>
      <div className="mb-5 h-5 w-36 animate-pulse rounded-full bg-[color:var(--rf-field)]" />
      <div className="grid gap-x-4 gap-y-10" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {Array.from({ length: Math.min(columns, SHELF_PREVIEW) }, (_, i) => (
          <SkeletonCard key={i} odd={i % 2 === 1} />
        ))}
      </div>
    </div>
  );
}

function SkeletonCard({ odd }: { odd: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="aspect-video animate-pulse rounded-[16px] bg-[color:var(--rf-field)]" />
      <div className="space-y-2">
        <div className={cn("h-3.5 animate-pulse rounded-full bg-[color:var(--rf-field)]", odd ? "w-3/5" : "w-4/5")} />
        <div className="h-3 w-2/5 animate-pulse rounded-full bg-[color:var(--rf-field)]" />
      </div>
    </div>
  );
}
