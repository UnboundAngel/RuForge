import { useEffect, useRef, type RefObject } from "react";
import { animate, m, useMotionValue, type PanInfo } from "motion/react";
import { Art } from "./Cards";
import { PlayFace, playLabel } from "./BufferRing";
import { DOCK_TRANSITION, DUR, PRESS_SPRING, PUSH_TRANSITION, releaseSpring, useReduced } from "../motion";
import { useClock } from "../playbackClock";
import { itemMediaType, type CompanionItem } from "../types";
import "./miniplayer.css";

const SWIPE_PX = 56;
const SWIPE_VELOCITY = 400;
// When a skip leaves the same track up (previous restarts a song past its intro), it slides back in after this.
const SAME_TRACK_MS = 150;

type Props = {
  item: CompanionItem;
  paused: boolean;
  buffering: boolean;
  duration: number;
  hasNext: boolean;
  direction: number;
  onOpen: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  /** The full player grows out of this card and collapses back into it. */
  cardRef: RefObject<HTMLDivElement | null>;
};

export function NowPlayingBar({ item, paused, buffering, duration, hasNext, direction, onOpen, onTogglePlay, onNext, onPrev, cardRef }: Props) {
  const swiped = useRef(false);
  const openRef = useRef<HTMLButtonElement>(null);
  const x = useMotionValue(0);
  const reduce = useReduced();
  const enterFrom = useRef<number | null>(null);
  const firstId = useRef(item.id);

  const width = () => (openRef.current?.offsetWidth ?? 320) + 16;

  const slideIn = (from: number) => {
    enterFrom.current = null;
    if (reduce) {
      x.jump(0);
      return;
    }
    x.jump(from);
    animate(x, 0, PUSH_TRANSITION);
  };

  useEffect(() => {
    if (item.id === firstId.current) return;
    firstId.current = item.id;
    slideIn(enterFrom.current ?? direction * width());
  }, [item.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const { offset, velocity } = info;
    const next = (offset.x < -SWIPE_PX || velocity.x < -SWIPE_VELOCITY) && hasNext;
    const prev = !next && (offset.x > SWIPE_PX || velocity.x > SWIPE_VELOCITY);
    if (!next && !prev) {
      animate(x, 0, reduce ? { duration: 0 } : releaseSpring(velocity.x));
      return;
    }
    const sign = next ? -1 : 1;
    const w = width();
    const id = item.id;
    void animate(x, sign * w, reduce ? { duration: 0 } : releaseSpring(velocity.x, DUR.push)).then(() => {
      enterFrom.current = -sign * w;
      if (next) onNext();
      else onPrev();
      window.setTimeout(() => {
        if (enterFrom.current !== null && firstId.current === id) slideIn(enterFrom.current);
      }, SAME_TRACK_MS);
    });
  };

  return (
    <m.div
      ref={cardRef}
      className="ph-mini"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 24 }}
      transition={DOCK_TRANSITION}
    >
      <m.button
        ref={openRef}
        type="button"
        className="ph-mini-open"
        aria-label={`Open player: ${item.title}`}
        drag="x"
        dragMomentum={false}
        style={{ x }}
        onPointerDownCapture={() => { swiped.current = false; }}
        onDragStart={() => { swiped.current = true; }}
        onDragEnd={onDragEnd}
        onClick={() => {
          if (!swiped.current) onOpen();
        }}
      >
        <span className="ph-mini-now">
          <Art item={item} className={`ph-mini-art${itemMediaType(item) === "video" ? " ph-mini-art--video" : ""}`} iconSize={18} />
          <span className="ph-mini-text">
            <span className="ph-mini-title">{item.title}</span>
            {item.artist ? <span className="ph-mini-artist">{item.artist}</span> : null}
          </span>
        </span>
      </m.button>
      <m.button
        type="button"
        className="ph-icon-btn ph-mini-play"
        onClick={onTogglePlay}
        aria-label={playLabel({ paused, buffering })}
        whileTap={{ scale: 0.88 }}
        transition={PRESS_SPRING}
      >
        <PlayFace paused={paused} buffering={buffering} icon={24} ring={34} />
      </m.button>
      <span className="ph-mini-progress" aria-hidden>
        <MiniProgressFill duration={duration} />
      </span>
    </m.div>
  );
}

function MiniProgressFill({ duration }: { duration: number }) {
  const t = useClock();
  const progress = duration > 0 ? Math.min(1, t / duration) : 0;
  return <span className="ph-mini-progress-fill" style={{ transform: `scaleX(${progress})` }} />;
}
