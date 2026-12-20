import { AnimatePresence, m } from "motion/react";
import { PRESS_SPRING, SELECTION_FADE, pageTransition } from "../../motion";
import { ScrubBar } from "../ScrubBar";
import { SpeedMenu } from "../SpeedMenu";
import { SaveButton } from "../SaveButton";
import { Repeat1, RfIcon } from "../icons";
import { MarqueeText } from "../MarqueeText";
import { PlayFace, playLabel } from "../BufferRing";
import { SWAP_ENTER, SWAP_EXIT, SWAP_REST } from "../playerMotion";
import { initialUnlessSeen } from "../useSeenOnce";
import type { CompanionItem, SponsorSegment } from "../../types";

type Props = {
  item: CompanionItem | null;
  infoSeen: boolean;
  direction: number;
  error: string | null;
  paused: boolean;
  buffering: boolean;
  duration: number;
  loop: boolean;
  shuffle: boolean;
  speed: number;
  speeds: readonly number[];
  sbEnabled: boolean;
  sbSegments: SponsorSegment[];
  hasPrev: boolean;
  hasNext: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (t: number) => void;
  onLoop: (on: boolean) => void;
  onShuffle: (on: boolean) => void;
  onSpeed: (s: number) => void;
  onSbEnabled: (on: boolean) => void;
  onOpenQueue: () => void;
};

export function ListenBody({
  item, infoSeen, direction, error, paused, buffering, duration, loop, shuffle, speed, speeds, sbEnabled, sbSegments, hasPrev, hasNext,
  onTogglePlay, onPrev, onNext, onSeek, onLoop, onShuffle, onSpeed, onSbEnabled, onOpenQueue,
}: Props) {
  return (
    <div className="ph-player-body">
      <m.div
        key={item?.id ?? "none"}
        className="ph-player-info"
        initial={initialUnlessSeen(infoSeen, { opacity: 0, x: direction * 16 })}
        animate={{ opacity: 1, x: 0 }}
        transition={pageTransition}
      >
        <div className="ph-player-heading">
          <div>
            <h2 className="ph-player-title"><MarqueeText text={item?.title ?? ""} /></h2>
            {item?.artist ? <p className="ph-player-artist">{item.artist}</p> : null}
          </div>
          {item ? <SaveButton item={item} size={26} /> : null}
        </div>
      </m.div>

      {error ? <p className="ph-player-error" role="alert">{error}</p> : null}

      <ScrubBar
        duration={duration}
        activeId={item?.id ?? null}
        spriteCount={0}
        sbSegments={sbEnabled ? sbSegments : []}
        onSeek={onSeek}
      />

      <div className="ph-transport">
        <button
          type="button"
          className={`ph-transport-side${shuffle ? " ph-transport-side--on" : ""}`}
          onClick={() => onShuffle(!shuffle)}
          aria-pressed={shuffle}
          aria-label={shuffle ? "Disable shuffle" : "Enable shuffle"}
        >
          <RfIcon name="shuffle" size={24} />
        </button>
        <button type="button" className="ph-transport-btn" onClick={onPrev} disabled={!hasPrev} aria-label="Previous track">
          <RfIcon name="skipPrev" size={34} />
        </button>
        <m.button
          type="button"
          className="ph-play"
          onClick={onTogglePlay}
          aria-label={playLabel({ paused, buffering })}
          whileTap={{ scale: 0.92 }}
          transition={PRESS_SPRING}
        >
          <PlayFace paused={paused} buffering={buffering} icon={28} ring={80} />
        </m.button>
        <button type="button" className="ph-transport-btn" onClick={onNext} disabled={!hasNext} aria-label="Next track">
          <RfIcon name="skipNext" size={34} />
        </button>
        <button
          type="button"
          className={`ph-transport-side${loop ? " ph-transport-side--on" : ""}`}
          onClick={() => onLoop(!loop)}
          aria-pressed={loop}
          aria-label={loop ? "Loop one" : "Loop off"}
        >
          <AnimatePresence mode="wait" initial={false}>
            <m.span
              key={loop ? "one" : "off"}
              className="ph-swap"
              initial={SWAP_ENTER}
              animate={SWAP_REST}
              exit={SWAP_EXIT}
              transition={SELECTION_FADE}
            >
              {loop ? <Repeat1 size={22} /> : <RfIcon name="loop" size={22} />}
            </m.span>
          </AnimatePresence>
        </button>
      </div>

      <div className="ph-utils">
        <SpeedMenu speed={speed} speeds={speeds} grow="up" onSpeed={onSpeed} />
        <span className="ph-utils-spacer" />
        {sbSegments.length > 0 ? (
          <button
            type="button"
            className={`ph-util${sbEnabled ? " ph-util--on" : ""}`}
            onClick={() => onSbEnabled(!sbEnabled)}
            aria-pressed={sbEnabled}
          >
            <span className="ph-cap">Skip sponsors</span>
          </button>
        ) : null}
        <button type="button" className="ph-icon-btn ph-utils-queue" onClick={onOpenQueue} aria-label="Up next">
          <RfIcon name="queue" size={24} />
        </button>
      </div>
    </div>
  );
}
