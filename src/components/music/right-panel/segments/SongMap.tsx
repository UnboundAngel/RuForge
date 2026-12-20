import type { SponsorBlockSegment } from "@/sponsorBlock";
import { sbSegmentColor } from "@/sponsorBlockColors";
import { partProgress } from "./chapterTitle";

export type MapPart = { key: string | number; start: number; end: number; label: string };

type Props = {
  parts: MapPart[];
  skips: SponsorBlockSegment[];
  duration: number;
  time: number;
  onSeek: (t: number) => void;
};

/**
 * The song as a row of its parts, each as wide as it is long. Played time fills red part by
 * part; SponsorBlock ranges sit on a thin lane underneath. Click anywhere in a part to land there.
 */
export function SongMap({ parts, skips, duration, time, onSeek }: Props) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex gap-[3px]">
        {parts.map((part) => {
          const span = part.end - part.start;
          const played = partProgress(time, part.start, part.end);
          return (
            <button
              key={part.key}
              type="button"
              className="rf-seg-map-part min-w-[3px] basis-0"
              style={{ flexGrow: Math.max(span, duration * 0.004) }}
              data-tooltip={part.label}
              data-live={played > 0 && played < 1 ? "true" : undefined}
              aria-label={`Play from ${part.label}`}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                const at = r.width > 0 ? (e.clientX - r.left) / r.width : 0;
                onSeek(part.start + Math.min(1, Math.max(0, at)) * span);
              }}
            >
              <span className="rf-seg-map-bar">
                <span className="rf-seg-map-fill" style={{ transform: `scaleX(${played})` }} />
              </span>
            </button>
          );
        })}
      </div>
      {skips.length > 0 && duration > 0 && (
        <div className="relative h-[3px]" aria-hidden>
          {skips.map((seg) => {
            const [start, end] = seg.segment;
            return (
              <span
                key={seg.UUID}
                className="absolute inset-y-0 rounded-full opacity-80"
                style={{
                  left: `${(start / duration) * 100}%`,
                  width: `${Math.max(((end - start) / duration) * 100, 0.6)}%`,
                  background: sbSegmentColor(seg.category, seg.actionType) ?? "#a8a8a8",
                }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
