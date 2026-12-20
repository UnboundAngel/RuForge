import { useReducedMotion } from "framer-motion";
import { Check, Music2, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { CancelPopParticles } from "../CancelPopParticles";
import {
  CHIP_SIZE,
  ORB_COMPLETE_FILL_MS,
  ORB_RING_OUTSET,
  STROKE,
} from "./orbShared";
import {
  cancelPopStyle,
  useOrbCancelSequence,
  useOrbCompleteSequence,
} from "./orbSequences";

export function OrbRing({
  pct,
  indeterminate,
  success,
  warning,
  cancel,
  orbSize,
  progressClassName = "rf-dock-chip-progress-stroke",
}: {
  pct: number;
  indeterminate?: boolean;
  success?: boolean;
  warning?: boolean;
  cancel?: boolean;
  orbSize: number;
  progressClassName?: string;
}) {
  const ringSz = orbSize + 8;
  const r = (ringSz - STROKE) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (Math.min(100, Math.max(0, pct)) / 100) * circ;
  const stroke = warning ? "#eab308" : success ? "#22c55e" : "var(--music-accent)";
  const track = warning
    ? "rgb(234 179 8 / 0.2)"
    : success
      ? "rgb(34 197 94 / 0.2)"
      : cancel
        ? "rgb(255 0 51 / 0.2)"
        : "rgb(255 255 255 / 0.12)";

  const svg = (
    <svg
      width={ringSz}
      height={ringSz}
      viewBox={`0 0 ${ringSz} ${ringSz}`}
      aria-hidden
    >
      <circle cx={ringSz / 2} cy={ringSz / 2} r={r} fill="none" stroke={track} strokeWidth={STROKE} />
      <circle
        cx={ringSz / 2}
        cy={ringSz / 2}
        r={r}
        fill="none"
        stroke={stroke}
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeDasharray={indeterminate ? `${circ * 0.28} ${circ * 0.72}` : circ}
        strokeDashoffset={indeterminate ? 0 : offset}
        transform={`rotate(-90 ${ringSz / 2} ${ringSz / 2})`}
        className={progressClassName}
      />
    </svg>
  );

  return (
    <div
      className={cn("pointer-events-none", indeterminate && "animate-spin")}
      style={{
        position: "absolute",
        top: -4,
        left: -4,
        width: ringSz,
        height: ringSz,
      }}
    >
      {svg}
    </div>
  );
}

export function TrackThumb({
  thumbnail,
  title,
  size,
}: {
  thumbnail: string | null;
  title: string;
  size: number;
}) {
  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-full"
      style={{ width: size, height: size }}
    >
      {thumbnail ? (
        <img
          src={thumbnail}
          alt={title}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      ) : (
        <div
          className="w-full h-full flex items-center justify-center"
          style={{ background: "var(--music-surface-raised)", color: "var(--music-text-muted)" }}
        >
          <Music2 size={Math.round(size * 0.4)} />
        </div>
      )}
    </div>
  );
}

export function PillProgressBorder({
  pct,
  indeterminate,
  success,
  warning,
  cancel,
  progressClassName = "rf-dock-chip-progress-stroke",
}: {
  pct: number;
  indeterminate?: boolean;
  success?: boolean;
  warning?: boolean;
  cancel?: boolean;
  progressClassName?: string;
}) {
  const stroke = warning ? "#eab308" : success ? "#22c55e" : "var(--music-accent)";
  const track = warning
    ? "rgb(234 179 8 / 0.2)"
    : success
      ? "rgb(34 197 94 / 0.2)"
      : cancel
        ? "rgb(255 0 51 / 0.2)"
        : "rgb(255 255 255 / 0.12)";
  const clamped = Math.min(100, Math.max(0, pct));
  const dash = indeterminate ? "28 72" : `${clamped} ${100 - clamped}`;

  return (
    // Inset by half the 2px stroke so the rects can be 100%: calc() is not a valid rect width
    // attribute, and WebKitGTK logged it as an error on every render.
    <svg
      className="pointer-events-none absolute inset-px h-[calc(100%-2px)] w-[calc(100%-2px)] overflow-visible"
      preserveAspectRatio="none"
      aria-hidden
    >
      <rect
        width="100%"
        height="100%"
        rx={CHIP_SIZE / 2}
        ry={CHIP_SIZE / 2}
        fill="none"
        stroke={track}
        strokeWidth={STROKE}
        vectorEffect="non-scaling-stroke"
      />
      <rect
        width="100%"
        height="100%"
        rx={CHIP_SIZE / 2}
        ry={CHIP_SIZE / 2}
        fill="none"
        stroke={stroke}
        strokeWidth={STROKE}
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray={dash}
        vectorEffect="non-scaling-stroke"
        className={cn(
          progressClassName,
          indeterminate && "rf-dock-pill-indeterminate-stroke",
        )}
      />
    </svg>
  );
}

export function TrackOrb({
  thumbnail,
  title,
  pct,
  indeterminate,
  completing,
  completeStartPct,
  cancelling,
  cancelStartPct,
  warning,
  size,
}: {
  thumbnail: string | null;
  title: string;
  pct: number;
  indeterminate?: boolean;
  completing?: boolean;
  completeStartPct?: number;
  cancelling?: boolean;
  cancelStartPct?: number;
  warning?: boolean;
  size: number;
}) {
  const reducedMotion = useReducedMotion();
  const completeSeq = useOrbCompleteSequence(!!completing, completeStartPct ?? pct);
  const cancelSeq = useOrbCancelSequence(!!cancelling, cancelStartPct ?? pct);
  const displayPct = completing
    ? completeSeq.ringPct
    : cancelling
      ? cancelSeq.ringPct
      : pct;
  const ringSuccess = !!completing && !warning;
  const ringWarning = !!completing && !!warning;
  const ringCancel = !!cancelling;
  const showIcon = !!completing;
  const frame = size + ORB_RING_OUTSET * 2;
  const iconSize = Math.round(size * 0.38);
  const progressClassName = completing
    ? "rf-orb-complete-stroke"
    : cancelling
      ? "rf-orb-cancel-stroke"
      : "rf-dock-chip-progress-stroke";
  const popStyle = cancelling
    ? cancelPopStyle(cancelSeq.popping, cancelSeq.popScale, cancelSeq.popOpacity, reducedMotion)
    : undefined;

  return (
    <div
      className="relative shrink-0 overflow-visible flex items-center justify-center"
      style={{ width: frame, height: frame }}
    >
      <div
        className="relative flex items-center justify-center"
        style={{ width: frame, height: frame, ...popStyle }}
      >
        <div className="relative" style={{ width: size, height: size }}>
          <TrackThumb thumbnail={thumbnail} title={title} size={size} />

          <OrbRing
            pct={displayPct}
            indeterminate={indeterminate && !completing && !cancelling}
            success={ringSuccess}
            warning={ringWarning}
            cancel={ringCancel}
            orbSize={size}
            progressClassName={progressClassName}
          />

        {showIcon && (
          <div
            className="absolute inset-0 z-[1] flex items-center justify-center rounded-full pointer-events-none"
            style={{
              background: "rgb(0 0 0 / 0.5)",
              opacity: completeSeq.iconOpacity,
              transform: `scale(${completeSeq.iconScale})`,
              transition: `
                transform ${ORB_COMPLETE_FILL_MS}ms cubic-bezier(0.16, 1, 0.3, 1),
                opacity ${ORB_COMPLETE_FILL_MS}ms ease-out
              `,
            }}
          >
            {warning ? (
              <TriangleAlert size={iconSize} strokeWidth={2.5} style={{ color: "#eab308" }} />
            ) : (
              <Check size={iconSize} strokeWidth={2.5} style={{ color: "#22c55e" }} />
            )}
          </div>
        )}
        </div>
      </div>
      <CancelPopParticles active={!!cancelling && cancelSeq.popped} />
    </div>
  );
}
