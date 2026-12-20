import { stepBandRange, type BandRange } from "@/lib/islandBandRange";
import { readBins, type AnalyserGraph } from "./audioAnalyserGraph";

/**
 * Log-spaced bands for compact 5-bar island visualizers (speech/music/video).
 * Ordered low-to-high frequency; `readIslandBandLevels` reverses this so the
 * leftmost bar carries the highest band (Apple's spectrum-analyzer layout:
 * highs on the left, bass on the right).
 */
const ISLAND_BAND_START = [1, 5, 14, 40, 100] as const;
const ISLAND_BAND_END = [5, 14, 40, 100, 280] as const;

export const ISLAND_BAND_COUNT = ISLAND_BAND_START.length;

/**
 * `gain` only scales the result down (mute, low volume); it never boosts, so loud tracks cannot
 * push every bar to the ceiling. Range normalization per band happens in `stepBandRange`.
 * `ranges` belong to the caller, not the graph, so they carry across an element swap: a
 * crossfade switching elements used to snap the bars to the other element's stale ranges.
 */
export function readIslandBandLevels(
  graph: AnalyserGraph,
  ranges: BandRange[],
  out: number[],
  gain = 1,
): void {
  const bins = readBins(graph);
  const count = Math.min(out.length, ISLAND_BAND_START.length);
  const scale = Math.min(1, Math.max(0, gain));

  const norm: number[] = [];
  for (let i = 0; i < count; i++) {
    const start = ISLAND_BAND_START[i];
    const end = Math.min(ISLAND_BAND_END[i], bins.length);
    let peak = 0;
    let sum = 0;
    const n = Math.max(1, end - start);
    for (let j = start; j < end; j++) {
      const v = bins[j] / 255;
      sum += v;
      if (v > peak) peak = v;
    }
    // Mostly average: the peak bin alone sits near max on most mixes and pins the bar.
    const raw = (sum / n) * 0.65 + peak * 0.35;
    norm.push(stepBandRange(ranges[i]!, raw));
  }

  // Light neighbor blend keeps motion coherent without forcing a permanent
  // middle-tall silhouette (Apple's bars stay largely independent).
  const smoothed: number[] = [];
  for (let i = 0; i < count; i++) {
    const prev = norm[i - 1] ?? norm[i];
    const next = norm[i + 1] ?? norm[i];
    smoothed.push((norm[i] * 0.82 + prev * 0.09 + next * 0.09) * scale);
  }

  // Reverse: leftmost bar = highest band (bass stays on the right).
  for (let i = 0; i < count; i++) {
    out[i] = smoothed[count - 1 - i];
  }

  for (let i = count; i < out.length; i++) {
    out[i] = 0;
  }
}
