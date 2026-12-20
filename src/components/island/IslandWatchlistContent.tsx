import { motion, useReducedMotion } from "motion/react";
import type { CSSProperties, MouseEvent } from "react";

import {
  IslandWatchlistFaces,
  IslandWatchlistRow,
  type IslandWatchlistFace,
  type IslandWatchlistRowData,
} from "./IslandWatchlistRow";
import { islandWatchlistCountLabel, islandWatchlistPillLabel } from "./islandWatchlistLayout";

export type IslandWatchlist = {
  /** Changes when the batch changes so the pill re-enters instead of silently swapping. */
  key: string;
  count: number;
  faces: IslandWatchlistFace[];
  rows: IslandWatchlistRowData[];
  /** Fresh batch: beats the music pill for a few seconds. */
  takeover: boolean;
};

const VISIBLE_ROWS = 3;

/** Reduced motion: no scale, no delay, instant opacity. */
function contentMotion(reduceMotion: boolean | null, restScale: number) {
  if (reduceMotion) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1, transition: { duration: 0 } },
      exit: { opacity: 0, transition: { duration: 0 } },
    };
  }
  return {
    initial: { opacity: 0, scale: restScale },
    animate: { opacity: 1, scale: 1, transition: { duration: 0.2, delay: 0.1 } },
    exit: { opacity: 0, scale: restScale, transition: { duration: 0.15 } },
  };
}

export function IslandWatchlistCompactContent({ watchlist }: { watchlist: IslandWatchlist }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      {...contentMotion(reduceMotion, 0.8)}
      className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2.5 px-3.5"
      role="status"
    >
      <IslandWatchlistFaces faces={watchlist.faces} />
      <span className="whitespace-nowrap text-[12px] font-medium text-stone-100">
        {islandWatchlistPillLabel(watchlist)}
      </span>
    </motion.div>
  );
}

export function IslandWatchlistExpandedContent({
  watchlist,
  accentColor,
  onQueue,
  onOpen,
  onMarkAllSeen,
  onShowMore,
}: {
  watchlist: IslandWatchlist;
  accentColor: string;
  onQueue: (videoId: string) => void;
  onOpen: (videoId: string) => void;
  onMarkAllSeen: () => void;
  onShowMore: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const shown = watchlist.rows.slice(0, VISIBLE_ROWS);
  const more = watchlist.count - shown.length;
  const stop = (fn: () => void) => (e: MouseEvent) => {
    e.stopPropagation();
    fn();
  };

  return (
    <motion.div
      {...contentMotion(reduceMotion, 0.95)}
      className="pointer-events-auto absolute inset-0 flex min-h-0 flex-col px-3 py-3"
      style={{ "--accent": accentColor } as CSSProperties}
      onClick={(e) => e.stopPropagation()}
    >
      <header className="flex h-6 shrink-0 items-center gap-2.5">
        <IslandWatchlistFaces faces={watchlist.faces} />
        <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-stone-100">
          {islandWatchlistCountLabel(watchlist.count)}
        </p>
      </header>
      <ul className="mt-2.5 flex min-h-0 flex-col gap-0.5">
        {shown.map((row) => (
          <IslandWatchlistRow key={row.videoId} row={row} onQueue={onQueue} onOpen={onOpen} />
        ))}
      </ul>
      <footer className="mt-2 flex h-4 shrink-0 items-center justify-between">
        <button
          type="button"
          onClick={stop(onMarkAllSeen)}
          className="text-[11px] font-medium text-stone-400 transition-colors duration-150 hover:text-[color:var(--accent)] motion-reduce:transition-none"
        >
          Mark all seen
        </button>
        {more > 0 ? (
          <button
            type="button"
            onClick={stop(onShowMore)}
            className="text-[11px] font-medium text-stone-400 transition-colors duration-150 hover:text-stone-100 motion-reduce:transition-none"
          >
            +{more} more in RuForge
          </button>
        ) : null}
      </footer>
    </motion.div>
  );
}
