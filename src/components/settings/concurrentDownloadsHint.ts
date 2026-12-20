import { CUSTOM_CONCURRENT_DOWNLOADS_MIN, MAX_CONCURRENT_DOWNLOADS_CAP } from "@/store/types";

export type Preset = "1" | "2" | "3" | "custom";

const HINTS: Record<Preset, string> = {
  "1": "Downloads one video at a time. Best for avoiding rate limits, and the recommended default.",
  "2": "Downloads two videos at a time. Still gentle on rate limits while finishing sooner.",
  "3": "Downloads three videos at a time. Faster for big batches, with a higher risk of rate limits.",
  custom: `Pick ${CUSTOM_CONCURRENT_DOWNLOADS_MIN} to ${MAX_CONCURRENT_DOWNLOADS_CAP} downloads at a time. More is faster but more likely to hit rate limits.`,
};

export function presetOf(n: number): Preset {
  return n === 1 || n === 2 || n === 3 ? (String(n) as Preset) : "custom";
}

export function concurrentDownloadsHint(concurrency: number): string {
  return HINTS[presetOf(concurrency)];
}
