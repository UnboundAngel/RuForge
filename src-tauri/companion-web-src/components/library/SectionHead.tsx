import type { ReactNode, Ref } from "react";
import { m } from "motion/react";
import { ArrowDownUp, Play, Shuffle } from "../icons";
import { PRESS_SPRING } from "../../motion";

type PlayProps = { label: string; onPlay: () => void; onShuffle: () => void };

/** Apple Music's list page: one round play at the end of the title row, shuffle quiet beside it. */
function PlayCluster({ label, onPlay, onShuffle }: PlayProps) {
  return (
    <span className="ph-lsh-play">
      <button type="button" className="ph-lsh-shuffle" onClick={onShuffle} aria-label={`Shuffle ${label}`}>
        <Shuffle size={22} strokeWidth={2.25} />
      </button>
      <m.button
        type="button"
        className="ph-lsh-bigplay"
        onClick={onPlay}
        aria-label={`Play ${label}`}
        whileTap={{ scale: 0.97 }}
        transition={PRESS_SPRING}
      >
        <Play size={20} fill="currentColor" strokeWidth={0} />
      </m.button>
    </span>
  );
}

type Props = {
  title: string;
  titleRef: Ref<HTMLHeadingElement>;
  /** Sits muted beside the title; the title already names what is counted. */
  count: number;
  /** Null hides the sort line, for an empty page. */
  sortText: string | null;
  onSort: () => void;
  play?: PlayProps | null;
  /** Quiet text action at the end of the sort line. */
  tools?: ReactNode;
};

/** Title row and sort line read as one block: no gap between them wider than the gap to the list. */
export function SectionHead({ title, titleRef, count, sortText, onSort, play, tools }: Props) {
  return (
    <header className="ph-lsh ph-pad-x">
      <div className="ph-lsh-row">
        <div className="ph-lsh-text">
          <h1 className="ph-lsh-title" ref={titleRef}>{title}</h1>
          {count > 0 ? <span className="ph-lsh-count">{count}</span> : null}
        </div>
        {play ? <PlayCluster {...play} /> : null}
      </div>
      {sortText ? (
        <div className="ph-lsh-tools">
          <button type="button" className="ph-lib-sort" onClick={onSort} aria-label={`Sorted by ${sortText}. Change sort`}>
            <ArrowDownUp size={15} strokeWidth={2.25} />
            <span key={sortText} className="ph-lib-sort-label">{sortText}</span>
          </button>
          {tools}
        </div>
      ) : null}
    </header>
  );
}
