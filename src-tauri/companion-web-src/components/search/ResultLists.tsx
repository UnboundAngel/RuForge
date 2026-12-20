import type { ReactNode } from "react";
import { m } from "motion/react";
import { contentFade, enterUp, staggerDelay } from "../../motion";
import { AlbumGridCard, AlbumRow, ArtistRow, VideoCard } from "../Cards";
import { SwipeRow } from "../SwipeRow";
import { TrackRow } from "../TrackRow";
import type { CompanionItem } from "../../types";
import type { Group } from "../../library";

/** One result list lives on a page at most this long; a narrower query is the way past it. */
const LIST_MAX = 150;

export type ListProps = {
  q: string;
  activeId: string | null;
  playsHere: (item: CompanionItem) => boolean;
  /** Plays `item` inside the queue it was found in. */
  onPlay: (item: CompanionItem) => void;
  onOpen: (group: Group) => void;
};

type SectionProps = { title: string; onMore?: () => void; children: ReactNode; /** Place on the page, for the entrance stagger. */ order?: number };

/** A result group; it rises in after the ones above it when it first appears, then stays put while the query changes. */
export function Section({ title, onMore, children, order = 0 }: SectionProps) {
  return (
    <m.section className="ph-find-sec" {...enterUp} transition={contentFade(staggerDelay(order))}>
      <div className="ph-find-head ph-pad-x">
        <h2 className="ph-find-title">{title}</h2>
        {onMore ? (
          <button type="button" className="ph-see-all" onClick={onMore}>
            See all
          </button>
        ) : null}
      </div>
      {children}
    </m.section>
  );
}

export function TrackList({ items, kindLabel, ...p }: ListProps & { items: CompanionItem[]; kindLabel?: boolean }) {
  return (
    <div className="ph-list ph-pad-x">
      {items.slice(0, LIST_MAX).map((item) => (
        <SwipeRow key={item.id} item={item} enabled={p.playsHere(item)}>
          <TrackRow
            item={item}
            active={item.id === p.activeId}
            playable={p.playsHere(item)}
            kindLabel={kindLabel}
            mark={p.q}
            onPlay={() => p.onPlay(item)}
          />
        </SwipeRow>
      ))}
    </div>
  );
}

export function ArtistList({ groups, q, onOpen }: { groups: Group[]; q: string; onOpen: ListProps["onOpen"] }) {
  return (
    <div className="ph-list ph-pad-x">
      {groups.slice(0, LIST_MAX).map((g) => <ArtistRow key={g.key} group={g} mark={q} onOpen={() => onOpen(g)} />)}
    </div>
  );
}

export function AlbumList({ groups, q, onOpen }: { groups: Group[]; q: string; onOpen: ListProps["onOpen"] }) {
  return (
    <div className="ph-list ph-pad-x">
      {groups.slice(0, LIST_MAX).map((g) => <AlbumRow key={g.key} group={g} mark={q} onOpen={() => onOpen(g)} />)}
    </div>
  );
}

export function AlbumGrid({ groups, onOpen }: { groups: Group[]; onOpen: ListProps["onOpen"] }) {
  return (
    <div className="ph-album-grid ph-pad-x">
      {groups.slice(0, LIST_MAX).map((g) => <AlbumGridCard key={g.key} group={g} onOpen={() => onOpen(g)} />)}
    </div>
  );
}

export function VideoFeed({ items, activeId, playsHere, onPlay }: Pick<ListProps, "activeId" | "playsHere" | "onPlay"> & { items: CompanionItem[] }) {
  return (
    <div className="ph-vfeed ph-pad-x">
      {items.slice(0, LIST_MAX).map((item) => (
        <VideoCard key={item.id} item={item} active={item.id === activeId} playable={playsHere(item)} onPlay={() => onPlay(item)} />
      ))}
    </div>
  );
}
