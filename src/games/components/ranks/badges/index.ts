import type { RankGlyph } from "../../../lib/ranks/ladders";
import { ID } from "./common";
import { hourglassBadge } from "./hourglass";
import { mapBadge } from "./map";
import { plaqueBadge } from "./plaques";
import { reelBadge } from "./reel";
import { systemsBadge } from "./systems";
import { treeRingsBadge } from "./treeRings";

const DRAW: Record<RankGlyph, (tier: number) => string> = {
  compass: mapBadge,
  hourglass: hourglassBadge,
  sprout: treeRingsBadge,
  lens: reelBadge,
  gamepad: systemsBadge,
  tome: plaqueBadge,
};

export const TIER_COUNT = 7;

const cache = new Map<string, string>();

/** SVG markup for one badge on a 128 box, with `idPrefix` in its clip ids. Built once per badge. */
export function badgeMarkup(glyph: RankGlyph, tier: number, idPrefix: string): string {
  const t = Math.min(Math.max(tier, 0), TIER_COUNT - 1);
  const key = `${glyph}:${t}`;
  let art = cache.get(key);
  if (art === undefined) {
    art = DRAW[glyph](t);
    cache.set(key, art);
  }
  return art.split(ID).join(idPrefix);
}
