import { useMemo } from "react";
import { m } from "motion/react";
import { DetailRow } from "./DetailRow";
import { SwipeRow } from "../SwipeRow";
import { trackLabel, type TrackLabel } from "./trackLabel";
import { ArrowDownUp } from "../icons";
import { contentFade, enterUp, staggerDelay } from "../../motion";
import type { Group } from "../../library";
import type { ArtistSort, CompanionItem } from "../../types";

const SORT_LABEL: Record<ArtistSort, string> = { album: "Album order", recent: "Recently added", title: "Title" };
const SORT_NEXT: Record<ArtistSort, ArtistSort> = { album: "recent", recent: "title", title: "album" };

/** Album rows drop the album artist, artist rows name the album, collection rows name everyone. */
function labelFor(group: Group, item: CompanionItem): TrackLabel {
  if (group.kind === "album") return trackLabel(item, group.subtitle);
  if (group.kind === "collection") return trackLabel(item, null);
  const own = trackLabel(item, group.title);
  return { title: own.title, credit: [own.credit, item.album].filter(Boolean).join(" · ") || null };
}

type Props = {
  group: Group;
  rows: CompanionItem[];
  sort: ArtistSort;
  activeId: string | null;
  playsHere: (item: CompanionItem) => boolean;
  onSort: (sort: ArtistSort) => void;
  onPlay: (item: CompanionItem) => void;
};

export function DetailTracks({ group, rows, sort, activeId, playsHere, onSort, onPlay }: Props) {
  const labels = useMemo(() => new Map(rows.map((item) => [item.id, labelFor(group, item)])), [group, rows]);
  return (
    <section className="ph-detail-section ph-dtracks">
      {group.kind === "artist" ? (
        <div className="ph-section-head">
          <h2 className="ph-section-label">Songs</h2>
          <button type="button" className="ph-sort" onClick={() => onSort(SORT_NEXT[sort])}>
            <ArrowDownUp size={14} strokeWidth={2.25} />
            {SORT_LABEL[sort]}
          </button>
        </div>
      ) : null}
      <m.div key={sort} className="ph-dlist">
        {rows.map((item, i) => (
          <m.div key={item.id} {...enterUp} transition={contentFade(staggerDelay(i + 1))}>
            <SwipeRow item={item} enabled={playsHere(item)}>
              <DetailRow
                item={item}
                label={labels.get(item.id)!}
                active={item.id === activeId}
                playable={playsHere(item)}
                onPlay={() => onPlay(item)}
              />
            </SwipeRow>
          </m.div>
        ))}
      </m.div>
    </section>
  );
}
