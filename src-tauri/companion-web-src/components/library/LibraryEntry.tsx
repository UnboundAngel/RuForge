import type { MouseEvent, ReactNode } from "react";
import { m } from "motion/react";
import { Art, NowPlayingMark } from "../Cards";
import { markPageOrigin } from "../pageOrigin";
import { SaveButton } from "../SaveButton";
import { useOfflineState } from "../../offlineStore";
import { addedAgo, isVideo, type Group } from "../../library";
import { fmtDuration, type CompanionItem } from "../../types";

type Shape = "square" | "round" | "wide";

type EntryProps = {
  shape: Shape;
  art: ReactNode;
  title: string;
  sub: string;
  saved?: boolean;
  active?: boolean;
  off?: boolean;
  end?: ReactNode;
  /** Pushes a page: remember the art so the page grows out of it. */
  zoom?: boolean;
  reorder?: string;
  onOpen: () => void;
};

/** Spotify's downloaded arrow, in the Music red: the only save state a resting row shows. */
export function SavedMark({ size = 14, className = "ph-le-saved" }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" role="img" aria-label="Saved on this phone">
      <circle cx="12" cy="12" r="12" fill="currentColor" />
      <path d="M12 6.5v9.5M7.8 12.2 12 16.4l4.2-4.2" fill="none" stroke="#0a0a0a" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function entryClass(shape: Shape, active?: boolean, off?: boolean): string {
  return `ph-le ph-le--${shape}${active ? " ph-le--active" : ""}${off ? " ph-le--off" : ""}`;
}

const REORDER = { layout: { duration: 0.32, ease: [0.32, 0.72, 0, 1] } } as const;

function open(e: MouseEvent<HTMLButtonElement>, props: EntryProps) {
  if (props.off) return;
  if (props.zoom) markPageOrigin(e.currentTarget.querySelector(".ph-le-art"));
  props.onOpen();
}

/**
 * One library entry. The same markup is a row in list view and a tile in grid view; library.css
 * decides which. With `reorder` set it glides to its new place when that key (the sort) changes,
 * and only then, so a long list is not measured on every render.
 */
function Entry(props: EntryProps) {
  const { shape, art, title, sub, saved, active, off, end, reorder } = props;
  return (
    <m.button
      type="button"
      className={entryClass(shape, active, off)}
      onClick={(e) => open(e, props)}
      aria-disabled={off}
      layout={reorder === undefined ? false : "position"}
      layoutDependency={reorder}
      transition={REORDER}
    >
      <span className={`ph-le-art ph-le-art--${shape}`}>{art}</span>
      <span className="ph-le-text">
        <span className="ph-le-title">{title}</span>
        <span className="ph-le-sub">
          {saved ? <SavedMark /> : null}
          <span className="ph-le-sub-text">{sub}</span>
        </span>
      </span>
      {end ? <span className="ph-le-end">{end}</span> : null}
    </m.button>
  );
}

function itemSub(item: CompanionItem, video: boolean, playable: boolean): string {
  if (!playable) return "Can't play on this device";
  // No album on songs: most downloads carry the title again as their album tag.
  return [item.artist, video ? addedAgo(item.addedAt) : null].filter(Boolean).join(" · ");
}

type ItemProps = { item: CompanionItem; active: boolean; playable: boolean; reorder?: string; onPlay: () => void };

export function ItemEntry({ item, active, playable, reorder, onPlay }: ItemProps) {
  const { saved, progress, queued, failed } = useOfflineState();
  const video = isVideo(item);
  // A row only grows a control while a save runs or has failed, so it can be stopped or retried in place.
  const busy = progress.has(item.id) || queued.has(item.id) || failed.has(item.id);
  const end = busy ? <SaveButton item={item} size={22} /> : active ? <NowPlayingMark /> : null;
  return (
    <Entry
      shape={video ? "wide" : "square"}
      art={
        <>
          <Art item={item} className="ph-fill-art" iconSize={video ? 22 : 20} />
          {video && item.durationSecs ? <span className="ph-le-time">{fmtDuration(item.durationSecs)}</span> : null}
        </>
      }
      title={item.title}
      sub={itemSub(item, video, playable)}
      saved={saved.has(item.id)}
      active={active}
      off={!playable}
      end={end}
      reorder={reorder}
      onOpen={onPlay}
    />
  );
}

export function GroupEntry({ group, reorder, onOpen }: { group: Group; reorder?: string; onOpen: () => void }) {
  const artist = group.kind === "artist";
  const art =
    artist && !group.cover?.hasThumb ? (
      <span className="ph-le-initial">{group.title.charAt(0).toUpperCase()}</span>
    ) : (
      <Art item={group.cover} className="ph-fill-art" iconSize={32} />
    );
  return (
    <Entry
      shape={artist ? "round" : "square"}
      art={art}
      title={group.title}
      sub={group.subtitle}
      zoom
      reorder={reorder}
      onOpen={onOpen}
    />
  );
}
