import { TIER_COLORS } from "../../lib/ranks/ladders";
import type { ResolvedRank } from "../../lib/ranks/resolve";

export function tierColor(tier: number): string {
  return TIER_COLORS[Math.min(Math.max(tier, 0), TIER_COLORS.length - 1)];
}

export function tierLine(rank: ResolvedRank): string {
  return rank.tier >= 0 ? `Tier ${rank.tier + 1} of ${rank.category.tiers.length}` : "Unranked";
}
