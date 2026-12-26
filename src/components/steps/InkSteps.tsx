import { useEffect, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, type IconType } from "@/components/icons/blade/icons";

import { overlaySettleTransition } from "@/lib/overlayMotion";
import { cn } from "@/lib/utils";
import { inkUnder } from "@/components/tips/inkPaths";
import { ShimmerText } from "./ShimmerText";
import { StepSketch, type SketchKind } from "./StepSketch";
import { InkThread } from "./inkPen";
import "./inkSteps.css";

export type InkStep = {
  id: string;
  label: string;
  /** Left out in a numbered list, which shows the step's number instead. */
  Icon?: IconType;
  done: boolean;
  /** Something is running on this step right now, in plain words, with the doodle that goes with it. */
  working?: { text: string; sketch: SketchKind } | null;
  /** Makes an open step a button that does it, or takes the user there. */
  run?: () => void;
  /** Shown on hover of a runnable step: what clicking does. */
  hint?: string;
  /** `data-tip-anchor` on the step's number or icon, so a pen trail can start from it. */
  anchor?: string;
  /** Shown at the end of the row while it is the step you're on: the button that does it. */
  action?: ReactNode;
};

/** Rows have a fixed height so the marker can sit on row n at n * row without measuring. */
const SIZES = {
  menu: { row: 36, text: "text-sm", hint: "text-xs", pad: "px-2", padPx: 8, icon: 16, gap: "gap-3" },
  page: { row: 48, text: "text-[15px]", hint: "text-sm", pad: "px-3", padPx: 12, icon: 18, gap: "gap-3.5" },
  /** Tall enough for a button to sit inside the spotlighted row with air around it. */
  card: { row: 60, text: "text-[15px]", hint: "text-sm", pad: "px-4", padPx: 16, icon: 18, gap: "gap-4" },
} as const;
type Size = keyof typeof SIZES;

/** In a numbered list the marker is a ring drawn around the number, so it is drawn this much bigger than an icon. */
const RING_SCALE = 1.9;

/** Long enough for the check to write itself in before the marker leaves, so finishing reads as fill, then move on. */
const FILL_MS = 760;

function Strike({ seed, fresh }: { seed: number; fresh: boolean }) {
  return (
    <svg className="rf-steps-strike" data-fresh={fresh || undefined} viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden>
      <path d={inkUnder(0, 6, 100, seed, 4)} pathLength={1} />
    </svg>
  );
}

function StepLabel({ step, index, fresh }: { step: InkStep; index: number; fresh: boolean }) {
  if (step.working) return <ShimmerText text={step.working.text} className="min-w-0 flex-1" />;
  return (
    <span className="min-w-0 flex-1 whitespace-nowrap">
      <span className="relative">
        {step.label}
        {step.done ? <Strike seed={31 + index * 7} fresh={fresh} /> : null}
      </span>
    </span>
  );
}

type Mark = { number: number | null; markerHere: boolean };

function StepIcon({ step, size, mark, fresh }: { step: InkStep; size: Size; mark: Mark; fresh: boolean }) {
  const px = SIZES[size].icon;
  const { Icon } = step;
  let glyph: ReactNode = null;
  if (step.done) glyph = <StepSketch kind="done" still={!fresh} size={px} />;
  else if (mark.number !== null) {
    glyph = (
      <span
        className={cn(
          "font-display text-sm font-bold leading-none tabular-nums",
          mark.markerHere ? "text-[color:var(--accent)]" : "text-stone-500",
          mark.markerHere && step.working && "opacity-0",
        )}
      >
        {mark.number}
      </span>
    );
  } else if (Icon) {
    glyph = (
      <Icon
        size={px}
        aria-hidden
        className={cn(
          "text-stone-500 transition-[color,opacity] duration-150 group-hover/step:text-[color:var(--accent)]",
          mark.markerHere && "opacity-0",
        )}
      />
    );
  }
  return (
    <span
      className="flex shrink-0 items-center justify-center text-[color:var(--accent)]"
      style={{ width: px }}
      data-tip-anchor={step.anchor}
    >
      {glyph}
    </span>
  );
}

function StepRow({ step, index, size, mark, fresh, onRan }: {
  step: InkStep;
  index: number;
  size: Size;
  mark: Mark;
  fresh: boolean;
  onRan?: () => void;
}) {
  const s = SIZES[size];
  const rowClass = cn(
    "relative flex w-full items-center rounded-xl text-left",
    s.text,
    s.pad,
    s.gap,
    step.done ? "text-stone-500" : "text-stone-200",
  );
  const body = (
    <>
      <StepIcon step={step} size={size} mark={mark} fresh={fresh} />
      <StepLabel step={step} index={index} fresh={fresh} />
      <span className="sr-only">{step.done ? "done" : step.working ? "working" : "to do"}</span>
    </>
  );

  if (step.done || step.working || !step.run) {
    return (
      <div className={rowClass} style={{ height: s.row }} data-state={step.done ? "done" : "open"} data-here={mark.markerHere || undefined}>
        {body}
        {mark.markerHere && step.action ? <span className="rf-steps-action flex shrink-0 items-center">{step.action}</span> : null}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => {
        step.run?.();
        onRan?.();
      }}
      style={{ height: s.row }}
      data-state="open"
      className={cn(rowClass, "group/step transition-[background-color,transform] duration-150 hover:bg-white/[0.06] active:scale-[0.98]")}
    >
      {body}
      {step.hint ? (
        <span
          className={cn(
            "flex shrink-0 items-center gap-1 font-semibold text-[color:var(--accent)] opacity-0 transition-opacity duration-150 group-hover/step:opacity-100 group-focus-visible/step:opacity-100",
            s.hint,
          )}
        >
          {step.hint}
          <ArrowRight size={12} aria-hidden />
        </span>
      ) : null}
    </button>
  );
}

/** Index the pen marker sits on: it waits on a step that just finished until that step's check has written in. */
function useMarkerIndex(current: number, reduce: boolean): number {
  const [at, setAt] = useState(current);
  useEffect(() => {
    if (at === current) return;
    const t = window.setTimeout(() => setAt(current), reduce ? 0 : FILL_MS);
    return () => window.clearTimeout(t);
  }, [at, current, reduce]);
  return at;
}

function Marker({ step, index, size, numbered, reduce }: {
  step: InkStep | null;
  index: number;
  size: Size;
  numbered: boolean;
  reduce: boolean;
}) {
  const s = SIZES[size];
  const sketch: SketchKind = step?.working?.sketch ?? "waiting";
  // A ring goes around the number; a working doodle replaces it at icon size.
  const ring = numbered && !step?.working;
  const px = ring ? Math.round(s.icon * RING_SCALE) : s.icon;
  return (
    <motion.span
      aria-hidden
      className={cn("pointer-events-none absolute left-0 top-0 z-10 flex items-center", s.pad)}
      style={{ height: s.row }}
      initial={false}
      animate={{ y: Math.max(0, index) * s.row }}
      transition={reduce ? { duration: 0 } : overlaySettleTransition}
    >
      <span
        className={cn("flex items-center justify-center text-[color:var(--accent)]", ring && "rf-doodle-ring")}
        style={{ width: s.icon }}
      >
        {step ? <StepSketch key={`${step.id}-${sketch}`} kind={sketch} size={px} /> : null}
      </span>
    </motion.span>
  );
}

/** A raised block behind the step you're on; it slides with the marker, so the eye follows the move. */
function Spotlight({ index, size, reduce }: { index: number; size: Size; reduce: boolean }) {
  const row = SIZES[size].row;
  return (
    <motion.span
      aria-hidden
      className="rf-steps-spot pointer-events-none absolute inset-x-0 top-0"
      style={{ height: row }}
      initial={{ opacity: 0, y: index * row }}
      animate={{ opacity: 1, y: index * row }}
      transition={reduce ? { duration: 0 } : overlaySettleTransition}
    />
  );
}

/**
 * A short list of steps with a pen marker on the one you're on. While that step runs, its words shimmer and the marker
 * doodles what is happening; when it finishes, its check writes in and its label gets struck through, then the marker
 * slides down to the next step. `numbered` shows 1, 2, 3 in place of icons, with the marker as a ring around the number
 * and a pen line joining each finished step to the next. `spotlight` raises the current row and quiets the ones ahead.
 */
export function InkSteps({ steps, size = "menu", numbered = false, spotlight = false, onRan }: {
  steps: InkStep[];
  size?: Size;
  numbered?: boolean;
  spotlight?: boolean;
  onRan?: () => void;
}) {
  const reduce = useReducedMotion() ?? false;
  // Steps already done when the list appeared sit still; only ones finished while it is up write their check in.
  const [doneAtOpen] = useState(() => new Set(steps.filter((st) => st.done).map((st) => st.id)));
  const current = steps.findIndex((st) => !st.done);
  const markerAt = useMarkerIndex(current, reduce);
  const settled = markerAt === current && current >= 0;
  const s = SIZES[size];

  return (
    <div className="relative flex flex-col" data-spotlight={spotlight || undefined}>
      {spotlight && current >= 0 ? <Spotlight index={markerAt} size={size} reduce={reduce} /> : null}
      {current >= 0 ? (
        <Marker step={settled ? steps[current] : null} index={markerAt} size={size} numbered={numbered} reduce={reduce} />
      ) : null}
      {numbered
        ? steps.slice(0, -1).map((st, i) =>
            st.done ? (
              <InkThread
                key={`thread-${st.id}`}
                x={s.padPx + s.icon / 2}
                top={i * s.row}
                row={s.row}
                ringClear={i + 1 === current ? Math.round((s.icon * RING_SCALE) / 2) + 1 : undefined}
                still={doneAtOpen.has(st.id)}
              />
            ) : null,
          )
        : null}
      {steps.map((st, i) => (
        <StepRow
          key={st.id}
          step={st}
          index={i}
          size={size}
          mark={{ number: numbered ? i + 1 : null, markerHere: settled && i === current }}
          fresh={!doneAtOpen.has(st.id)}
          onRan={onRan}
        />
      ))}
    </div>
  );
}
