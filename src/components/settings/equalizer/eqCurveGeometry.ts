import { EQ_BAND_COUNT, EQ_GAIN_MAX_DB, EQ_GAIN_MIN_DB, clampEqGain } from "@/playback/equalizer/eqPresets";

const RANGE_DB = EQ_GAIN_MAX_DB - EQ_GAIN_MIN_DB;
/** Drags land on half-dB steps, the finest change anyone hears. */
export const EQ_DRAG_STEP_DB = 0.5;

/** 0 at the top of the graph (+12 dB), 1 at the bottom (-12 dB). */
export function gainToFrac(db: number): number {
  return (EQ_GAIN_MAX_DB - db) / RANGE_DB;
}

export function fracToGain(frac: number): number {
  const raw = EQ_GAIN_MAX_DB - frac * RANGE_DB;
  return clampEqGain(Math.round(raw / EQ_DRAG_STEP_DB) * EQ_DRAG_STEP_DB);
}

/** Bands are octaves apart, so even spacing is already a log-frequency axis. */
export function bandCenterFrac(i: number): number {
  return (i + 0.5) / EQ_BAND_COUNT;
}

export function bandAtFrac(frac: number): number {
  return Math.min(EQ_BAND_COUNT - 1, Math.max(0, Math.floor(frac * EQ_BAND_COUNT)));
}

const r = (n: number) => Math.round(n * 100) / 100;

/**
 * Smooth path through each band's point (Catmull-Rom drawn as cubic Beziers), held flat out to
 * both edges. `fill` closes it down to the 0 dB line so boosts and cuts read as area.
 */
export function eqCurvePath(gains: readonly number[], w: number, h: number, fill = false): string {
  const pts: [number, number][] = gains.map((g, i) => [bandCenterFrac(i) * w, gainToFrac(g) * h]);
  const first = pts[0] ?? [0, h / 2];
  const last = pts[pts.length - 1] ?? first;
  const all: [number, number][] = [[0, first[1]], ...pts, [w, last[1]]];
  let d = `M${r(all[0]![0])},${r(all[0]![1])}`;
  for (let i = 0; i < all.length - 1; i++) {
    const p0 = all[Math.max(0, i - 1)]!;
    const p1 = all[i]!;
    const p2 = all[i + 1]!;
    const p3 = all[Math.min(all.length - 1, i + 2)]!;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${r(c1x)},${r(c1y)} ${r(c2x)},${r(c2y)} ${r(p2[0])},${r(p2[1])}`;
  }
  if (!fill) return d;
  const zero = r(gainToFrac(0) * h);
  return `${d} L${w},${zero} L0,${zero} Z`;
}

export function formatEqGain(db: number): string {
  if (db === 0) return "0 dB";
  return `${db > 0 ? "+" : ""}${Number.isInteger(db) ? db : db.toFixed(1)} dB`;
}

export function formatEqBand(hz: number): string {
  return hz >= 1000 ? `${hz / 1000}K` : String(hz);
}
