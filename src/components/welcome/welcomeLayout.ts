import { QUEST_LEFT, QUEST_TOP } from "./welcomeInkPaths";

/** Panel sizes in px at zoom 1; the last stop is wider for its thumbnail row. */
const QUEST_W = [460, 460, 560] as const;
const QUEST_H = 262;

/**
 * The map scales with the window but text never drops under its real size, so below full size the panels
 * keep their size and overlap the map instead. Positions come back in the panel layer's own units.
 */
export function questLayout(scale: number) {
  const zoom = Math.max(1, scale);
  const stageW = 1280 * scale;
  const stageH = 800 * scale;
  const clamp = (v: number, max: number) => Math.max(0, Math.min(v, max));
  const lefts = QUEST_LEFT.map((x, i) => clamp(x * scale, stageW - QUEST_W[i] * zoom) / zoom);
  const top = clamp(QUEST_TOP * scale, stageH - QUEST_H * zoom) / zoom;
  return { zoom, lefts, top, compact: scale < 0.95 };
}
