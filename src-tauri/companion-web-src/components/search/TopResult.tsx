import { Art, NowPlayingMark } from "../Cards";
import { MarqueeText } from "../MarqueeText";
import { itemMediaType, type CompanionItem } from "../../types";
import type { Group } from "../../library";
import type { Top } from "./searchIndex";

type Props = {
  top: Top;
  activeId: string | null;
  onPlay: (item: CompanionItem) => void;
  onOpen: (group: Group) => void;
};

function describe(top: Top): { title: string; meta: string; cover: CompanionItem | null; round: boolean } {
  if (top.group) {
    const g = top.group;
    return { title: g.title, meta: g.kind === "artist" ? `Artist · ${g.subtitle}` : `Album · ${g.subtitle}`, cover: g.cover, round: g.kind === "artist" };
  }
  const kind = itemMediaType(top.item) === "video" ? "Video" : "Song";
  return { title: top.item.title, meta: [kind, top.item.artist].filter(Boolean).join(" · "), cover: top.item, round: false };
}

/** The single best match, bigger than a row so the eye lands on it before the lists. */
export function TopResult({ top, activeId, onPlay, onOpen }: Props) {
  const { title, meta, cover, round } = describe(top);
  const playing = !!top.item && top.item.id === activeId;
  return (
    <button type="button" className="ph-top" data-swipe-open={top.group ? true : undefined} onClick={() => (top.group ? onOpen(top.group) : onPlay(top.item))}>
      <Art item={cover} className={`ph-top-art${round ? " ph-top-art--round" : ""}`} iconSize={28} />
      <span className="ph-top-text">
        <MarqueeText text={title} className="ph-top-title" hover />
        <span className="ph-top-meta">{meta}</span>
      </span>
      {playing ? <NowPlayingMark /> : null}
    </button>
  );
}
