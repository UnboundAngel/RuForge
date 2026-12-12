import type { RefObject } from "react";
import { cn } from "@/lib/utils";
import { Slider } from "@/components/ui/Slider";
import { PLAYER_PLAYBACK_SPEEDS } from "@/hooks/usePlayerKeyboardShortcuts";
import { hideInPlace } from "@/components/settings/equalizer/hideInPlace";
import { MusicQuickPopover } from "../MusicQuickPopover";

const WIDTH = 280;
const LAST = PLAYER_PLAYBACK_SPEEDS.length - 1;

/** A speed set elsewhere (the mini player's hold) may sit between notches; the thumb takes the nearest. */
function nearestIndex(speed: number): number {
  let best = 0;
  PLAYER_PLAYBACK_SPEEDS.forEach((s, i) => {
    if (Math.abs(s - speed) < Math.abs(PLAYER_PLAYBACK_SPEEDS[best] - speed)) best = i;
  });
  return best;
}

/** Playback speed from the player bar: one snapping slider instead of an eight-row list. */
export function SpeedQuickPopover({
  open,
  onClose,
  anchorRef,
  speed,
  onSetSpeed,
}: {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<HTMLElement | null>;
  speed: number;
  onSetSpeed: (speed: number) => void;
}) {
  const reset = hideInPlace(speed !== 1);

  return (
    <MusicQuickPopover
      open={open}
      onClose={onClose}
      anchorRef={anchorRef}
      title="Playback speed"
      width={WIDTH}
      headerEnd={
        <button
          type="button"
          {...reset}
          onClick={() => onSetSpeed(1)}
          className={cn(reset.className, "text-[12px] font-medium text-stone-400 hover:text-stone-100")}
        >
          Reset
        </button>
      }
    >
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <Slider
            label="Playback speed"
            level={nearestIndex(speed) / LAST}
            valueText={`${speed}×`}
            stops={PLAYER_PLAYBACK_SPEEDS.length}
            onChange={(level) => {
              const next = PLAYER_PLAYBACK_SPEEDS[Math.round(level * LAST)];
              if (next !== speed) onSetSpeed(next);
            }}
            onMiddleClick={() => onSetSpeed(1)}
            thumbFill="var(--music-menu-fill)"
          />
        </div>
        <span className="w-10 shrink-0 text-right text-[13px] font-medium tabular-nums text-stone-200">{speed}×</span>
      </div>
    </MusicQuickPopover>
  );
}
