import type { ReactNode } from "react";
import { AnimatePresence, m } from "motion/react";
import { FADE_OUT } from "../../motion";
import { CoverCard } from "../Cards";
import { Shelf } from "../SquishShelf";
import { Clock, X } from "../icons";
import type { Group } from "../../library";
import type { CompanionItem } from "../../types";

const SHELF_MAX = 12;
const TERMS_MAX = 5;

type Props = {
  recent: string[];
  played: CompanionItem[];
  /** Most-played-from artists first, as the index ranks them. */
  artists: Group[];
  activeId: string | null;
  /** The browse grid; null when the library is empty. */
  browse: ReactNode;
  onPick: (term: string) => void;
  onDrop: (term: string) => void;
  onClear: () => void;
  onPlay: (item: CompanionItem, list: CompanionItem[], context: string) => void;
  onOpen: (group: Group) => void;
};

function RecentTerms({ recent, onPick, onDrop, onClear }: Pick<Props, "recent" | "onPick" | "onDrop" | "onClear">) {
  return (
    <section className="ph-find-sec ph-pad-x">
      <div className="ph-find-head">
        <h2 className="ph-find-title">Recent searches</h2>
        <button type="button" className="ph-see-all" onClick={onClear}>
          Clear
        </button>
      </div>
      <AnimatePresence initial={false}>
        {recent.slice(0, TERMS_MAX).map((term) => (
          <m.div key={term} className="ph-find-term" exit={{ opacity: 0, x: -24, transition: FADE_OUT }}>
            <button type="button" className="ph-find-term-go" onClick={() => onPick(term)}>
              <Clock size={18} strokeWidth={2} />
              <span className="ph-find-term-text">{term}</span>
            </button>
            <button type="button" className="ph-find-term-x" onClick={() => onDrop(term)} aria-label={`Remove ${term}`}>
              <X size={16} strokeWidth={2.25} />
            </button>
          </m.div>
        ))}
      </AnimatePresence>
    </section>
  );
}

/** Empty query: what was searched lately, the library to browse, your artists, then what was played. */
export function SearchRest({ recent, played, artists, activeId, browse, onPlay, onOpen, ...terms }: Props) {
  if (!browse) return <p className="ph-empty ph-pad-x">dang.. nothing here yet. download something on your PC and it shows up here</p>;
  return (
    <>
      {recent.length > 0 ? <RecentTerms recent={recent} {...terms} /> : null}
      {browse}
      {artists.length > 1 ? (
        <Shelf title="Your artists" className="ph-find-shelf ph-find-artists">
          {artists.slice(0, SHELF_MAX).map((g) => (
            <CoverCard key={g.key} cover={g.cover} title={g.title} onClick={() => onOpen(g)} />
          ))}
        </Shelf>
      ) : null}
      {played.length > 0 ? (
        <Shelf title="Jump back in" className="ph-find-shelf">
          {played.slice(0, SHELF_MAX).map((item) => (
            <CoverCard
              key={item.id}
              cover={item}
              title={item.title}
              subtitle={item.artist}
              active={item.id === activeId}
              onClick={() => onPlay(item, played, "Recently played")}
            />
          ))}
        </Shelf>
      ) : null}
    </>
  );
}
