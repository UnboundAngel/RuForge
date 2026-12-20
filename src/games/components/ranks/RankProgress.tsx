import { cn } from "@/lib/utils";
import type { ResolvedRank } from "../../lib/ranks/resolve";
import { tierColor } from "./rankLabels";

/** Progress from the current tier to the next, filled in the color of the tier being chased. */
export function RankProgress({ rank, className }: { rank: ResolvedRank; className?: string }) {
  const chasing = rank.next ? rank.tier + 1 : rank.tier;
  return (
    <div className={cn("h-[6px] overflow-hidden rounded-full bg-[color:var(--rf-field)]", className)}>
      <div
        className="h-full origin-left rounded-full"
        style={{ backgroundColor: tierColor(chasing), transform: `scaleX(${rank.progress})` }}
      />
    </div>
  );
}

