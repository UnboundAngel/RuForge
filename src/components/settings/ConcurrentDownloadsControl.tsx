import { Minus, Plus } from "lucide-react";
import { CUSTOM_CONCURRENT_DOWNLOADS_MIN, MAX_CONCURRENT_DOWNLOADS_CAP } from "@/store/types";
import { SettingsSelect, type SelectOption } from "./SettingsSelect";

type Preset = "1" | "2" | "3" | "custom";

const OPTIONS: readonly SelectOption<Preset>[] = [
  { value: "1", label: "Sequential (1)" },
  { value: "2", label: "Mild parallel (2)" },
  { value: "3", label: "Higher parallel (3)" },
  { value: "custom", label: "Custom" },
];

const HINTS: Record<Preset, string> = {
  "1": "Downloads one video at a time. Best for avoiding rate limits, and the recommended default.",
  "2": "Downloads two videos at a time. Still gentle on rate limits while finishing sooner.",
  "3": "Downloads three videos at a time. Faster for big batches, with a higher risk of rate limits.",
  custom: `Pick ${CUSTOM_CONCURRENT_DOWNLOADS_MIN} to ${MAX_CONCURRENT_DOWNLOADS_CAP} downloads at a time. More is faster but more likely to hit rate limits.`,
};

function presetOf(n: number): Preset {
  return n === 1 || n === 2 || n === 3 ? (String(n) as Preset) : "custom";
}

export function concurrentDownloadsHint(concurrency: number): string {
  return HINTS[presetOf(concurrency)];
}

export function ConcurrentDownloadsControl({
  concurrency,
  onChange,
}: {
  concurrency: number;
  onChange: (n: number) => void;
}) {
  const preset = presetOf(concurrency);
  const bump = (delta: number) => {
    const next = concurrency + delta;
    // Stepping below the custom range lands back on the Higher preset rather than a blank state.
    onChange(next < CUSTOM_CONCURRENT_DOWNLOADS_MIN ? 3 : Math.min(MAX_CONCURRENT_DOWNLOADS_CAP, next));
  };
  return (
    <div className="flex items-center gap-2">
      {preset === "custom" && (
        <div className="rf-settings-seg">
          <button
            type="button"
            aria-label="Fewer downloads at a time"
            onClick={() => bump(-1)}
            className="rf-settings-seg-item rf-settings-seg-item--icon"
          >
            <Minus size={14} />
          </button>
          <span className="rf-settings-seg-value">{concurrency}</span>
          <button
            type="button"
            aria-label="More downloads at a time"
            onClick={() => bump(1)}
            disabled={concurrency >= MAX_CONCURRENT_DOWNLOADS_CAP}
            className="rf-settings-seg-item rf-settings-seg-item--icon"
          >
            <Plus size={14} />
          </button>
        </div>
      )}
      <SettingsSelect
        value={preset}
        options={OPTIONS}
        ariaLabel="Concurrent downloads"
        onChange={(p) =>
          onChange(p === "custom" ? Math.max(CUSTOM_CONCURRENT_DOWNLOADS_MIN, concurrency) : Number(p))
        }
      />
    </div>
  );
}
