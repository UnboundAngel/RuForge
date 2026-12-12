import { EQ_LEVELS } from "@/playback/equalizer/eqPresets";
import { Slider } from "@/components/ui/Slider";
import { cn } from "@/lib/utils";

const LAST = EQ_LEVELS.length - 1;

/** Ends hug the track edges so the outer labels never overhang the panel. */
function stopAlign(i: number) {
  if (i === 0) return "left-0";
  if (i === LAST) return "right-0";
  return "-translate-x-1/2";
}

/** Strength as a snapping slider with a named stop under each notch: the popover is too narrow for four segments. */
export function EqStrengthSlider({
  value,
  onChange,
  thumbFill,
}: {
  value: number;
  onChange: (level: number) => void;
  thumbFill: string;
}) {
  return (
    <div>
      <Slider
        label="Strength"
        level={value / LAST}
        valueText={EQ_LEVELS[value]?.label}
        stops={EQ_LEVELS.length}
        onChange={(level) => {
          const next = Math.round(level * LAST);
          if (next !== value) onChange(next);
        }}
        thumbFill={thumbFill}
      />
      <div className="relative mt-1.5 h-4 text-[11.5px]">
        {EQ_LEVELS.map((lvl, i) => (
          <button
            key={lvl.label}
            type="button"
            tabIndex={-1}
            onClick={() => onChange(i)}
            className={cn(
              "absolute top-0 transition-colors duration-150",
              stopAlign(i),
              i === value ? "font-semibold text-stone-100" : "text-stone-500 hover:text-stone-300",
            )}
            style={i > 0 && i < LAST ? { left: `${(i / LAST) * 100}%` } : undefined}
          >
            {lvl.label}
          </button>
        ))}
      </div>
    </div>
  );
}
