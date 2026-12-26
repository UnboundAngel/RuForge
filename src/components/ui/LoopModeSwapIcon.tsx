import { useRef, useState } from "react";
import { drawRepeat } from "@/components/icons/blade/bladeControls";
import { useBladeSprings, type SpringTuning } from "@/components/icons/blade/bladeMotion";
import type { LoopMode } from "@/playbackLoopStorage";
import { cn } from "@/lib/utils";

type Props = {
  mode: LoopMode;
  size?: number;
  className?: string;
};

const STOP: Record<LoopMode, number> = { off: 0, all: 1, one: 2 };
const SPRINGS: SpringTuning[] = [[13, 1]];

/** The centre mark grows out of the loop and goes back into it, always forward around off, all, one. */
export function LoopModeSwapIcon({ mode, size = 16, className }: Props) {
  const path = useRef<SVGPathElement>(null);
  const [turn, setTurn] = useState(STOP[mode]);
  const ahead = (STOP[mode] - (turn % 3) + 3) % 3;
  if (ahead) setTurn(turn + ahead);
  const [first] = useState(() => drawRepeat(STOP[mode]));
  useBladeSprings([turn], SPRINGS, ([x]) => path.current?.setAttribute("d", drawRepeat(x)));

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={cn("shrink-0 overflow-visible", className)}
      aria-hidden
    >
      <path ref={path} d={first} />
    </svg>
  );
}
