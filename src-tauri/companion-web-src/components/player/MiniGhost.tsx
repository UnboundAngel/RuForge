import { m, type MotionValue } from "motion/react";
import { PlayPauseMorphIcon } from "../icons";
import type { CompanionItem } from "../../types";

type Props = {
  item: CompanionItem;
  paused: boolean;
  box: Record<"top" | "left" | "width" | "height", MotionValue<number>>;
  bg: MotionValue<number>;
  text: MotionValue<number>;
};

/** The mini bar's own parts ride inside the video sheet and arrive as it shrinks, so nothing pops in at the end. */
export function MiniGhost({ item, paused, box, bg, text }: Props) {
  return (
    <m.div className="ph-mini ph-mini--ghost" style={{ ...box, position: "absolute" }} aria-hidden>
      <m.span className="ph-mini-ghost-bg" style={{ opacity: bg }} />
      <span className="ph-mini-open">
        <span className="ph-mini-now">
          <span className="ph-mini-art ph-mini-art--video ph-mini-ghost-hole" />
          <m.span className="ph-mini-text" style={{ opacity: text }}>
            <span className="ph-mini-title">{item.title}</span>
            {item.artist ? <span className="ph-mini-artist">{item.artist}</span> : null}
          </m.span>
        </span>
      </span>
      <m.span className="ph-icon-btn ph-mini-play" style={{ opacity: text }}>
        <PlayPauseMorphIcon playing={!paused} size={24} />
      </m.span>
    </m.div>
  );
}
