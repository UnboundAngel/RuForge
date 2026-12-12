import { useEffect, useRef, useState } from "react";
import { animate, useReducedMotion } from "motion/react";
import { overlayPanelTransition } from "@/lib/overlayMotion";
import { cn } from "@/lib/utils";
import { EQ_BANDS_HZ, EQ_GAIN_MAX_DB, EQ_GAIN_MIN_DB, clampEqGain } from "@/playback/equalizer/eqPresets";
import {
  EQ_DRAG_STEP_DB,
  bandAtFrac,
  bandCenterFrac,
  eqCurvePath,
  formatEqBand,
  formatEqGain,
  fracToGain,
  gainToFrac,
} from "./eqCurveGeometry";

const DEFAULT_GRAPH_H = 140;
const VB_W = 1000;
/** A press this close to a dot grabs it where it is instead of jumping it to the pointer. */
const GRAB_PX = 14;
const KEY_BIG_STEP_DB = 3;
const DOT_R = 5;
const DOT_R_ACTIVE = 6.5;

/** Preset switches glide between curves; drags and reduced motion follow the pointer exactly. */
function useTweenedCurve(target: readonly number[], instant: boolean): readonly number[] {
  const [shown, setShown] = useState(target);
  const shownRef = useRef(target);
  useEffect(() => {
    const from = shownRef.current;
    const show = (v: readonly number[]) => {
      shownRef.current = v;
      setShown(v);
    };
    if (instant || from.every((g, i) => g === target[i])) {
      show(target);
      return;
    }
    const ctl = animate(0, 1, {
      ...overlayPanelTransition,
      onUpdate: (t) => show(target.map((g, i) => (from[i] ?? 0) + (g - (from[i] ?? 0)) * t)),
    });
    return () => ctl.stop();
  }, [target, instant]);
  return shown;
}

export function EqCurveEditor({
  gains,
  onDraft,
  onCommit,
  className,
  height: graphH = DEFAULT_GRAPH_H,
}: {
  gains: readonly number[];
  /** Plot height in px; the player bar popover draws a shorter one. */
  height?: number;
  /** Every pointer move, so the sound follows the drag before anything is saved. */
  onDraft: (gains: number[]) => void;
  onCommit: (gains: number[]) => void;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const boxRef = useRef<HTMLDivElement>(null);
  const dotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [draft, setDraft] = useState<number[] | null>(null);
  const draftRef = useRef<number[] | null>(null);
  const drag = useRef<{ band: number; offset: number } | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);

  const shown = useTweenedCurve(draft ?? gains, draft != null || reduce === true);
  const active = dragging ?? hover ?? focused;

  const fracsAt = (clientX: number, clientY: number) => {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r || r.width === 0) return null;
    return { x: (clientX - r.left) / r.width, y: (clientY - r.top) / r.height };
  };

  const setBand = (band: number, frac: number) => {
    const base = draftRef.current ?? [...gains];
    const db = fracToGain(Math.min(1, Math.max(0, frac)));
    if (base[band] === db && draftRef.current) return;
    const next = base.slice();
    next[band] = db;
    draftRef.current = next;
    setDraft(next);
    onDraft(next);
  };

  // Unmounting mid-drag still saves, through the latest props rather than the first render's.
  const commitRef = useRef(onCommit);
  commitRef.current = onCommit;

  const endDrag = () => {
    if (!drag.current) return;
    drag.current = null;
    setDragging(null);
    const done = draftRef.current;
    draftRef.current = null;
    // Saved before the draft clears so the curve never flashes back to the old one.
    if (done) commitRef.current(done);
    setDraft(null);
  };

  useEffect(() => endDrag, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const f = fracsAt(e.clientX, e.clientY);
    if (!f) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const band = bandAtFrac(f.x);
    const dotFrac = gainToFrac(gains[band] ?? 0);
    const near = Math.abs(dotFrac - f.y) * graphH <= GRAB_PX;
    drag.current = { band, offset: near ? dotFrac - f.y : 0 };
    setDragging(band);
    dotRefs.current[band]?.focus({ preventScroll: true });
    if (!near) setBand(band, f.y);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const f = fracsAt(e.clientX, e.clientY);
    if (!f) return;
    if (drag.current) setBand(drag.current.band, f.y + drag.current.offset);
    else setHover(bandAtFrac(f.x));
  };

  const onDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const f = fracsAt(e.clientX, e.clientY);
    if (!f) return;
    const next = [...gains];
    next[bandAtFrac(f.x)] = 0;
    onCommit(next);
  };

  const onDotKey = (band: number) => (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? KEY_BIG_STEP_DB : EQ_DRAG_STEP_DB;
    const nudge =
      e.key === "ArrowUp" ? step : e.key === "ArrowDown" ? -step : e.key === "PageUp" ? KEY_BIG_STEP_DB : e.key === "PageDown" ? -KEY_BIG_STEP_DB : 0;
    if (nudge !== 0) {
      e.preventDefault();
      e.stopPropagation();
      const next = [...gains];
      next[band] = clampEqGain((next[band] ?? 0) + nudge);
      onCommit(next);
      return;
    }
    const move = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (move === 0) return;
    e.preventDefault();
    e.stopPropagation();
    dotRefs.current[band + move]?.focus();
  };

  const labelBelow = (g: number) => gainToFrac(g) < 0.22;

  return (
    <div className={cn("flex gap-3", className)}>
      <div className="w-7 shrink-0 py-3 text-right text-[10px] font-semibold tabular-nums text-stone-500" aria-hidden>
        <div className="relative" style={{ height: graphH }}>
          {[EQ_GAIN_MAX_DB, 0, EQ_GAIN_MIN_DB].map((db) => (
            <span
              key={db}
              className="absolute right-0 -translate-y-1/2 leading-3"
              style={{ top: `${gainToFrac(db) * 100}%` }}
            >
              {db > 0 ? `+${db}` : db}
            </span>
          ))}
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <div
          className="rf-graph-well cursor-ns-resize touch-none select-none overflow-hidden rounded-[14px] py-3"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
          onPointerLeave={() => setHover(null)}
          onDoubleClick={onDoubleClick}
        >
          <div ref={boxRef} className="relative" style={{ height: graphH }}>
            <svg
              className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
              viewBox={`0 0 ${VB_W} ${graphH}`}
              preserveAspectRatio="none"
              aria-hidden
            >
              <line
                x1={0}
                x2={VB_W}
                y1={gainToFrac(0) * graphH}
                y2={gainToFrac(0) * graphH}
                className="stroke-white/10"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={eqCurvePath(shown, VB_W, graphH, true)}
                className="fill-[color:color-mix(in_srgb,var(--accent)_16%,transparent)]"
              />
              <path
                d={eqCurvePath(shown, VB_W, graphH)}
                fill="none"
                className="stroke-[color:var(--accent)]"
                strokeWidth={2}
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {/* SVG like the line, so the dots rasterize with it and never snap off it mid-animation; no viewBox keeps them round. */}
            <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden>
              {EQ_BANDS_HZ.map((hz, i) => (
                <circle
                  key={hz}
                  cx={`${bandCenterFrac(i) * 100}%`}
                  cy={gainToFrac(shown[i] ?? 0) * graphH}
                  r={active === i ? DOT_R_ACTIVE : DOT_R}
                  strokeWidth={2}
                  className="fill-[color:var(--accent)] stroke-[color:var(--rf-set-well)] transition-[r] duration-150"
                />
              ))}
            </svg>
            {EQ_BANDS_HZ.map((hz, i) => {
              const g = shown[i] ?? 0;
              const live = gains[i] ?? 0;
              const on = active === i;
              return (
                <div
                  key={hz}
                  ref={(el) => {
                    dotRefs.current[i] = el;
                  }}
                  role="slider"
                  tabIndex={0}
                  aria-label={`${formatEqBand(hz)} Hz`}
                  aria-orientation="vertical"
                  aria-valuemin={EQ_GAIN_MIN_DB}
                  aria-valuemax={EQ_GAIN_MAX_DB}
                  aria-valuenow={draft?.[i] ?? live}
                  aria-valuetext={formatEqGain(draft?.[i] ?? live)}
                  onKeyDown={onDotKey(i)}
                  onFocus={() => setFocused(i)}
                  onBlur={() => setFocused((f) => (f === i ? null : f))}
                  className="absolute left-0 top-0 grid h-6 w-6 place-items-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-white/40"
                  style={{
                    left: `${bandCenterFrac(i) * 100}%`,
                    transform: `translate(-50%, -50%) translateY(${gainToFrac(g) * graphH}px)`,
                  }}
                >
                  <span
                    className={cn(
                      "pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[color:var(--rf-set-well)] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-stone-100 transition-opacity duration-150",
                      labelBelow(g) ? "top-6" : "bottom-6",
                      on ? "opacity-100" : "opacity-0",
                    )}
                    aria-hidden
                  >
                    {formatEqGain(draft?.[i] ?? live)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="mt-2 grid grid-cols-10 text-center text-[10px] font-semibold uppercase tracking-wider text-stone-500" aria-hidden>
          {EQ_BANDS_HZ.map((hz, i) => (
            <span key={hz} className={cn("transition-colors duration-150", active === i && "text-stone-200")}>
              {formatEqBand(hz)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
