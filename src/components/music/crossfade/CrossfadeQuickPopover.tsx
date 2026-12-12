import { useState, type RefObject } from "react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/components/downloader/downloaderFormat";
import { Slider } from "@/components/ui/Slider";
import { MusicQuickPopover } from "../MusicQuickPopover";
import { musicCrossfadePlan, type MusicCrossfadePlan } from "../musicCrossfade";
import { MUSIC_CROSSFADE_MAX_SEC, MUSIC_CROSSFADE_SUGGESTED_SEC } from "../musicCrossfadeStorage";

const WIDTH = 280;
const MIN_SEC = 1;
const STEPS = MUSIC_CROSSFADE_MAX_SEC - MIN_SEC;

function planNote(plan: MusicCrossfadePlan): string | null {
  switch (plan.kind) {
    case "loop-one":
      return "Skipped while Repeat one is on";
    case "too-short":
      return "This song is too short to fade";
    case "fades":
      return `Next song fades in at ${formatDuration(plan.startAt)}`;
    default:
      return null;
  }
}

/** Crossfade from the player bar: on/off, length, and when the next song comes in. */
export function CrossfadeQuickPopover({
  open,
  onClose,
  anchorRef,
  crossfadeSec,
  onSetCrossfadeSec,
  duration,
}: {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<HTMLElement | null>;
  crossfadeSec: number;
  onSetCrossfadeSec: (sec: number) => void;
  duration: number;
}) {
  const loopOne = useRuforgeStore((s) => s.loopMode === "one");
  // Switching back on returns to the length used last, not the suggested one.
  const [lastOn, setLastOn] = useState(crossfadeSec > 0 ? crossfadeSec : MUSIC_CROSSFADE_SUGGESTED_SEC);
  const on = crossfadeSec > 0;
  const shown = on ? crossfadeSec : lastOn;
  const note = planNote(musicCrossfadePlan(duration, crossfadeSec, loopOne));

  const set = (sec: number) => {
    if (sec > 0) setLastOn(sec);
    if (sec !== crossfadeSec) onSetCrossfadeSec(sec);
  };

  return (
    <MusicQuickPopover
      open={open}
      onClose={onClose}
      anchorRef={anchorRef}
      title="Crossfade"
      enabled={on}
      onEnabledChange={(next) => set(next ? lastOn : 0)}
      width={WIDTH}
    >
      <div className={cn("flex items-center gap-3 transition-opacity duration-150", !on && "opacity-50")}>
        <div className="min-w-0 flex-1">
          <Slider
            label="Crossfade length"
            level={(shown - MIN_SEC) / STEPS}
            valueText={on ? `${shown} seconds` : "Off"}
            stops={STEPS + 1}
            onChange={(level) => set(MIN_SEC + Math.round(level * STEPS))}
            thumbFill="var(--music-menu-fill)"
          />
        </div>
        <span className="w-7 shrink-0 text-right text-[13px] font-medium tabular-nums text-stone-200">{shown}s</span>
      </div>
      {note && <p className="pt-2.5 text-[12px] leading-snug text-stone-400">{note}</p>}
    </MusicQuickPopover>
  );
}
