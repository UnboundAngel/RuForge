import { useId, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

const SPRING = { type: "spring", stiffness: 500, damping: 35 } as const;

export type SegmentedOption<T> = { value: T; label: string };

export function SettingsSegmented<T extends string | number | boolean>({
  value,
  options,
  onChange,
  ariaLabel,
  hidden = false,
  className,
  children,
}: {
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (next: T) => void;
  ariaLabel: string;
  /** Fades out but keeps its place, for rows where the choice does nothing right now. */
  hidden?: boolean;
  className?: string;
  /** Extra controls inside the well, after the options. */
  children?: ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  // Per instance, or two controls on one page would hand their pills to each other.
  const pillId = useId();
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      aria-hidden={hidden || undefined}
      className={cn("rf-settings-seg transition-opacity duration-200", hidden && "pointer-events-none opacity-0", className)}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={hidden ? -1 : 0}
            onClick={() => {
              if (!on) onChange(o.value);
            }}
            className="rf-settings-seg-item"
          >
            {on && (
              <motion.span
                layoutId={pillId}
                className="rf-settings-seg-pill"
                transition={reduceMotion ? { duration: 0 } : SPRING}
              />
            )}
            <span className="rf-settings-seg-label">{o.label}</span>
          </button>
        );
      })}
      {children}
    </div>
  );
}
