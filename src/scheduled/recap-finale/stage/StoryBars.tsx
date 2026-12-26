import { Volume2, VolumeX, X } from "@/components/icons/blade/icons";

const ROUND =
  "grid size-[30px] shrink-0 place-items-center rounded-full outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current active:scale-[0.97]";

export type BarsProps = {
  count: number;
  /** -1 before the first slide. */
  step: number;
  playing: boolean;
  onPick: (step: number) => void;
  onEnd: () => void;
  onClose: () => void;
  /** Absent when there is nothing to play. */
  sound?: { muted: boolean; toggle: () => void };
};

export function StoryBars({ count, step, playing, onPick, onEnd, onClose, sound, dark, shade }: BarsProps & { dark: boolean; shade: boolean }) {
  return (
    <div className={`rp-bars absolute inset-x-0 top-[var(--rf-titlebar-h)] z-10 flex h-[34px] items-center gap-1.5 pl-4 pr-2 ${dark ? "rp-ink" : "rp-paper"}`}>
      <div
        className="pointer-events-none absolute inset-x-0 -bottom-10 -top-[var(--rf-titlebar-h)] bg-[linear-gradient(rgb(23_18_15/0.88)_45%,transparent)] transition-opacity duration-300"
        style={{ opacity: shade ? 1 : 0 }}
      />
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          type="button"
          aria-label={`Slide ${i + 1} of ${count}`}
          aria-current={i === step ? "step" : undefined}
          className="group relative h-full min-w-0 flex-1 outline-none"
          onClick={() => onPick(i)}
        >
          <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-current">
            <span className={`absolute inset-0 bg-current ${i === step ? "opacity-45" : "opacity-28 group-hover:opacity-45"}`} />
            {i < step && <span className="absolute inset-0 bg-current" />}
            {i === step && (
              <span
                className="rp-fill absolute inset-0 origin-left bg-current"
                style={{ animationPlayState: playing ? "running" : "paused" }}
                onAnimationEnd={onEnd}
              />
            )}
          </span>
        </button>
      ))}
      <div className="relative ml-auto flex shrink-0">
        {sound && (
          <button
            type="button"
            aria-label={sound.muted ? "Unmute" : "Mute"}
            data-tooltip={sound.muted ? "Unmute" : "Mute"}
            className={ROUND}
            onClick={sound.toggle}
          >
            {sound.muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
          </button>
        )}
        <button type="button" aria-label="Close" className={ROUND} onClick={onClose}>
          <X size={20} />
        </button>
      </div>
    </div>
  );
}
