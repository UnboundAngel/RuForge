import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { overlaySettleTransition } from "@/lib/overlayMotion";
import { WARN_TEXT } from "./warnText";
import { isInFlight, type RowProgress } from "./toolRowsStore";

export type CheckState = "ok" | "warn" | "pending";

const CHECK_ICON = {
  ok: <CheckCircle2 size={15} className="text-stone-500" aria-hidden />,
  warn: <AlertTriangle size={15} className={WARN_TEXT} aria-hidden />,
  pending: <Loader2 size={15} className="animate-spin text-stone-600" aria-hidden />,
} as const;

const MB = 1024 * 1024;

function progressText({ step, fraction, bytes }: RowProgress): string {
  if (step === "waiting") return "Waiting";
  if (step === "checking") return "Checking";
  if (step === "unpacking") return "Unpacking";
  if (!bytes) return `Downloading ${Math.round(fraction * 100)}%`;
  return `Downloading ${Math.round((fraction * bytes) / MB)} / ${Math.round(bytes / MB)} MB`;
}

/** Same shapes as lucide's CheckCircle2, so the drawn check settles into the static one without a jump. */
function DrawnCheck() {
  const reduce = useReducedMotion();
  const draw = (delay: number) => ({
    initial: { pathLength: reduce ? 1 : 0 },
    animate: { pathLength: 1 },
    transition: reduce ? { duration: 0 } : { ...overlaySettleTransition, delay },
  });
  return (
    <svg
      width={15}
      height={15}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0 text-stone-500"
      aria-hidden
    >
      <motion.circle cx="12" cy="12" r="10" {...draw(0)} />
      <motion.path d="m9 12 2 2 4-4" {...draw(0.22)} />
    </svg>
  );
}

function InstallProgress({ progress }: { progress: RowProgress }) {
  return (
    <span className="flex shrink-0 items-center gap-3">
      <span className="text-[12.5px] tabular-nums text-stone-300">{progressText(progress)}</span>
      <span className="h-1 w-20 overflow-hidden rounded-full bg-[color:var(--rf-field-raised)]">
        <span
          className="block h-full origin-left rounded-full bg-[color:var(--accent)] transition-transform duration-100 ease-linear motion-reduce:transition-none"
          style={{ transform: `scaleX(${progress.fraction})` }}
        />
      </span>
    </span>
  );
}

export function CheckRow({
  state,
  label,
  job,
  detail,
  progress,
}: {
  state: CheckState;
  label: string;
  job?: string;
  detail: string;
  progress?: RowProgress;
}) {
  const installing = isInFlight(progress);
  // Only a row seen installing draws its check in; one that was already fine just shows it.
  const [landing, setLanding] = useState(false);
  if (installing && !landing) setLanding(true);

  return (
    <div className="flex h-11 items-center gap-3">
      <span className="min-w-0 flex-1 truncate text-[13px] text-stone-100">
        {label}
        {job && <span className="ml-2 text-stone-500">{job}</span>}
      </span>
      {installing ? (
        <InstallProgress progress={progress} />
      ) : (
        <span className={cn("shrink-0 text-[12.5px]", state === "warn" ? WARN_TEXT : "text-stone-400")}>{detail}</span>
      )}
      {installing ? (
        <span className="size-[15px] shrink-0" aria-hidden />
      ) : landing && state === "ok" ? (
        <DrawnCheck />
      ) : (
        CHECK_ICON[state]
      )}
    </div>
  );
}
