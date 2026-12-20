import { useId } from "react";
import type { RankGlyph } from "../../lib/ranks/ladders";
import { cn } from "@/lib/utils";
import { badgeMarkup } from "./badges";


/**
 * A rank badge: each category is its own object (map, hourglass, log, reel, game system, plaque)
 * and the tier shows through material, wear and amount.
 * `locked` keeps the art but sinks it, so the ladder still previews what each tier looks like.
 * `tier < 0` (unranked) previews the first tier, locked.
 */
export function RankEmblem({
  glyph,
  tier,
  locked = false,
  size = 64,
  className,
}: {
  glyph: RankGlyph;
  tier: number;
  locked?: boolean;
  size?: number;
  className?: string;
}) {
  const shown = Math.max(tier, 0);
  const dim = locked || tier < 0;
  const idPrefix = `rb${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg aria-hidden viewBox="0 0 128 128" width={size} height={size} className={cn("shrink-0", className)}>
      <g
        opacity={dim ? 0.38 : 1}
        dangerouslySetInnerHTML={{ __html: badgeMarkup(glyph, shown, idPrefix) }}
      />
    </svg>
  );
}
