import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const SIZES = { sm: "w-8 h-8", md: "w-10 h-10" } as const;

type Props = {
  /** Names what a click does now ("Collapse Your Library"); also the tooltip. */
  label: string;
  onClick: () => void;
  size?: keyof typeof SIZES;
  className?: string;
  children: ReactNode;
};

/**
 * A button that flips one control between two states (expand and collapse, open and close).
 * Both states render it at the same spot with the same `size`, so the cursor can stay still and
 * click it back; only the icon swaps. Callers anchor it the same way in both layouts.
 */
export function StateToggleButton({ label, onClick, size = "md", className, children }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("shrink-0 flex items-center justify-center rounded-full", SIZES[size], className)}
      aria-label={label}
      data-tooltip={label}
    >
      {children}
    </button>
  );
}
