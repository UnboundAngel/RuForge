import type { HeatmapPoint } from "./ScrubHeatmap";

/** Replays pile up in the opening seconds from people just starting the video, so those never count as the peak. */
const PEAK_MIN_START_SEC = 10;
/** Neighbours this close to the top value join the peak, so a plateau is labelled as one stretch. */
const PEAK_SHARE = 0.85;

/** The stretch YouTube would label "Most replayed": the highest sample past the intro and its near-equal neighbours. */
export function mostReplayedRange(points: HeatmapPoint[]): { start: number; end: number } | null {
  let top = -1;
  for (let i = 0; i < points.length; i++) {
    if (points[i]!.start < PEAK_MIN_START_SEC) continue;
    if (top < 0 || points[i]!.value > points[top]!.value) top = i;
  }
  if (top < 0 || points[top]!.value <= 0) return null;
  const cut = points[top]!.value * PEAK_SHARE;
  let lo = top;
  let hi = top;
  while (lo > 0 && points[lo - 1]!.value >= cut && points[lo - 1]!.start >= PEAK_MIN_START_SEC) lo--;
  while (hi < points.length - 1 && points[hi + 1]!.value >= cut) hi++;
  return { start: points[lo]!.start, end: points[hi]!.end };
}
