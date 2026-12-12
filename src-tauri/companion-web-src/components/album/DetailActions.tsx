import { m } from "motion/react";
import { PageSave } from "./PageSave";
import { PlayPauseMorphIcon, RfIcon } from "../icons";
import { PRESS_SPRING } from "../../motion";
import type { CompanionItem } from "../../types";

type Props = {
  title: string;
  playable: CompanionItem[];
  playing: boolean;
  /** The page's list is the one loaded, so the big button pauses instead of restarting. */
  loaded: boolean;
  onPlay: (item: CompanionItem, list: CompanionItem[], context: string) => void;
  onShuffle: (list: CompanionItem[], context: string) => void;
  onTogglePlay: () => void;
};

/** Save left, the big play centered, shuffle right: one balanced row under a centered title. */
export function DetailActions({ title, playable, playing, loaded, onPlay, onShuffle, onTogglePlay }: Props) {
  const empty = playable.length === 0;
  return (
    <div className="ph-dactions">
      <PageSave items={playable} label={title} />
      <m.button
        type="button"
        className="ph-bigplay"
        disabled={empty}
        onClick={() => (loaded ? onTogglePlay() : playable[0] && onPlay(playable[0], playable, title))}
        aria-label={playing ? `Pause ${title}` : `Play ${title}`}
        whileTap={{ scale: 0.92 }}
        transition={PRESS_SPRING}
      >
        <PlayPauseMorphIcon playing={playing} size={28} />
      </m.button>
      <button type="button" className="ph-dicon" onClick={() => onShuffle(playable, title)} disabled={empty} aria-label={`Shuffle ${title}`}>
        <RfIcon name="shuffle" size={28} />
      </button>
    </div>
  );
}
