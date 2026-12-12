import { useRef } from "react";
import { clamp01 } from "@/lib/clamp";
import { cn } from "@/lib/utils";

/**
 * The one slider (Music player bar look): 4px track, white fill, 12px square thumb with a
 * 2px white ring. `thumbFill` is the surface behind it, so the thumb reads as a hollow ring.
 */
export function Slider({
  level,
  onChange,
  label,
  valueText,
  step = 0.05,
  onDragChange,
  onMiddleClick,
  thumbFill,
  className,
  stops,
}: {
  /** 0 to 1; pass 0 while muted. */
  level: number;
  onChange: (level: number) => void;
  label: string;
  /** Read out instead of the percentage, e.g. "5 seconds". */
  valueText?: string;
  /** Arrow-key increment, 0 to 1. */
  step?: number;
  onDragChange?: (dragging: boolean) => void;
  onMiddleClick?: () => void;
  thumbFill: string;
  /** Sizes the hit area; the track is centered in it. */
  className?: string;
  /** Evenly spaced positions to snap to, ends included; notches mark the ones ahead of the thumb. */
  stops?: number;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const pct = clamp01(level) * 100;
  const gaps = stops && stops > 1 ? stops - 1 : 0;
  const snap = (l: number) => (gaps ? Math.round(l * gaps) / gaps : l);
  const keyStep = gaps ? 1 / gaps : step;

  const levelAt = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    return rect && rect.width > 0 ? snap(clamp01((clientX - rect.left) / rect.width)) : level;
  };

  const onMouseDown = (e: React.MouseEvent) => {
    if (e.button === 1 && onMiddleClick) {
      e.preventDefault();
      e.stopPropagation();
      onMiddleClick();
      return;
    }
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    onDragChange?.(true);
    onChange(levelAt(e.clientX));
    const onMove = (ev: MouseEvent) => onChange(levelAt(ev.clientX));
    const onUp = (ev: MouseEvent) => {
      onChange(levelAt(ev.clientX));
      onDragChange?.(false);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const next =
      e.key === "ArrowRight" || e.key === "ArrowUp"
        ? level + keyStep
        : e.key === "ArrowLeft" || e.key === "ArrowDown"
          ? level - keyStep
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? 1
              : null;
    if (next == null) return;
    e.preventDefault();
    e.stopPropagation();
    onChange(snap(clamp01(next)));
  };

  // Snapping sliders glide to the stop they land on; free ones follow the pointer exactly.
  const glide = gaps ? "transition-transform duration-150 ease-out" : "";

  return (
    <div
      ref={trackRef}
      className={cn("relative h-4 cursor-pointer outline-none", className)}
      onMouseDown={onMouseDown}
      onKeyDown={onKeyDown}
      tabIndex={0}
      role="slider"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-valuetext={valueText}
      aria-label={label}
    >
      <div className="absolute top-1/2 h-1 w-full -translate-y-1/2 rounded-sm bg-white/[0.18]" />
      {Array.from({ length: gaps ? gaps + 1 : 0 }, (_, i) => (i / gaps) * 100)
        .filter((at) => at > pct && at < 100)
        .map((at) => (
          <div
            key={at}
            className="pointer-events-none absolute top-1/2 h-2 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/40"
            style={{ left: `${at}%` }}
          />
        ))}
      {/* Positioned by transform, not width/left, so a snap can animate without layout. */}
      <div className="pointer-events-none absolute top-1/2 h-1 w-full -translate-y-1/2 overflow-hidden rounded-sm">
        <div className={cn("h-full w-full origin-left bg-white", glide)} style={{ transform: `scaleX(${pct / 100})` }} />
      </div>
      <div className={cn("pointer-events-none absolute inset-0", glide)} style={{ transform: `translateX(${pct}%)` }}>
        <div
          className="absolute left-0 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-sm border-2 border-white"
          style={{ background: thumbFill }}
        />
      </div>
    </div>
  );
}
