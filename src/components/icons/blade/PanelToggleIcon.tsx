import { useRef, type SVGProps } from "react";
import { cn } from "@/lib/utils";
import { useBladeSprings, type SpringTuning } from "./bladeMotion";
import { drawPanel } from "./bladeSearchPanel";

const TUNING: readonly SpringTuning[] = [[18, 0.8]];

type Props = SVGProps<SVGSVGElement> & { open: boolean; size: number };

/** Sidebar toggle: the chevron turns and the strip travels as the sidebar opens or closes. */
export function PanelToggleIcon({ open, size, className, ...rest }: Props) {
  const ref = useRef<SVGPathElement>(null);
  useBladeSprings([open ? 1 : 0], TUNING, ([p], [v]) => ref.current?.setAttribute("d", drawPanel(p, v)));
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden
      {...rest}
      className={cn("shrink-0", className)}
    >
      <path ref={ref} />
    </svg>
  );
}
