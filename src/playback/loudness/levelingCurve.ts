/** Mirrors `LoudnessProfile` in src-tauri/src/commands/loudness/mod.rs. */
export type LoudnessProfile = {
  v: number;
  integrated: number;
  lra: number;
  truePeak: number;
  step: number;
  /** Tenths of LUFS. */
  shortTerm: number[];
  /** Tenths of LUFS. */
  momentaryMax: number[];
};

export type LevelingCurve = {
  step: number;
  /** Gain in dB for each step; one value when leveling is per file only. */
  gainDb: Float32Array;
};

/**
 * Below the usual -14 streaming level on purpose: element volume cannot exceed 1, so a lower
 * target leaves room to lift quiet files at normal slider positions.
 */
export const TARGET_LUFS = -18;
const MAX_FILE_BOOST_DB = 10;
const MAX_FILE_CUT_DB = -20;
const TRUE_PEAK_CEILING_DB = -1;

const SILENCE_LUFS = -50;
/** How far the leveler moves a passage toward the file's own average (1 = fully flat). */
const DYNAMIC_STRENGTH = 0.8;
const MAX_DYNAMIC_BOOST_DB = 9;
const MAX_DYNAMIC_CUT_DB = -12;
/** Momentary bursts may sit this far above target before the curve cuts ahead of them. */
const BURST_HEADROOM_LU = 7;
const LOUDNESS_WINDOW_SEC = 3;
const CUT_LOOKAHEAD_SEC = 1.5;
const SMOOTH_SEC = 1.5;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Static gain that brings the whole file to target, holding boosts under the true-peak ceiling. */
export function fileGainDb(p: LoudnessProfile): number {
  const raw = TARGET_LUFS - p.integrated;
  if (raw <= 0) return Math.max(raw, MAX_FILE_CUT_DB);
  const peakRoom = Math.max(0, TRUE_PEAK_CEILING_DB - p.truePeak);
  return Math.min(raw, MAX_FILE_BOOST_DB, peakRoom);
}

function windowMean(values: (number | null)[], center: number, radius: number): number | null {
  let sum = 0;
  let n = 0;
  for (let i = Math.max(0, center - radius); i <= Math.min(values.length - 1, center + radius); i++) {
    const v = values[i];
    if (v == null) continue;
    sum += v;
    n++;
  }
  return n ? sum / n : null;
}

/**
 * Integrated loudness is gated toward the loud stretches, so a file with a few loud scenes would
 * pull every quiet passage under target. The typical audible passage is the better anchor here.
 */
function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  return s[s.length >> 1]!;
}

/** Silent steps take the nearest audible correction so quiet gaps never get pumped up. */
function fillGaps(values: (number | null)[]): number[] {
  const out = new Array<number>(values.length);
  let last: number | null = null;
  for (let i = 0; i < values.length; i++) {
    if (values[i] != null) last = values[i]!;
    out[i] = last ?? NaN;
  }
  let next: number | null = null;
  for (let i = values.length - 1; i >= 0; i--) {
    if (values[i] != null) next = values[i]!;
    if (Number.isNaN(out[i])) out[i] = next ?? 0;
  }
  return out;
}

export function buildLevelingCurve(p: LoudnessProfile, dynamic: boolean): LevelingCurve {
  const n = p.shortTerm.length;
  if (!dynamic || n === 0 || p.step <= 0) return { step: p.step || 1, gainDb: Float32Array.of(fileGainDb(p)) };

  const steps = (sec: number) => Math.max(1, Math.round(sec / p.step));
  const loudness = p.shortTerm.map((t) => (t / 10 > SILENCE_LUFS ? t / 10 : null));
  const anchor = median(loudness.filter((v): v is number => v != null)) ?? p.integrated;
  const base = clamp(TARGET_LUFS - anchor, MAX_FILE_CUT_DB, MAX_FILE_BOOST_DB);
  const radius = steps(LOUDNESS_WINDOW_SEC);
  const correction: (number | null)[] = loudness.map((v, i) => {
    if (v == null) return null;
    const local = windowMean(loudness, i, radius);
    if (local == null) return null;
    return clamp((anchor - local) * DYNAMIC_STRENGTH, MAX_DYNAMIC_CUT_DB, MAX_DYNAMIC_BOOST_DB);
  });
  const filled = fillGaps(correction);

  const ahead = steps(CUT_LOOKAHEAD_SEC);
  const smooth = steps(SMOOTH_SEC);
  const ceiling = TARGET_LUFS + BURST_HEADROOM_LU;
  // The min reaches back as far as the smoothing radius so the averaging below cannot lift a cut
  // back up over the burst it was made for.
  const guarded = filled.map((c, i) => {
    let g = c;
    for (let j = Math.max(0, i - smooth); j <= Math.min(n - 1, i + ahead); j++) {
      g = Math.min(g, filled[j]!);
      const burst = (p.momentaryMax[j] ?? -700) / 10;
      if (burst > SILENCE_LUFS) g = Math.min(g, ceiling - burst - base);
    }
    return g;
  });

  const gainDb = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    let count = 0;
    for (let j = Math.max(0, i - smooth); j <= Math.min(n - 1, i + smooth); j++) {
      sum += guarded[j]!;
      count++;
    }
    gainDb[i] = base + sum / count;
  }
  return { step: p.step, gainDb };
}

/** Linear gain at `timeSec`, interpolated between curve steps. */
export function curveGainAt(curve: LevelingCurve, timeSec: number): number {
  const g = curve.gainDb;
  if (g.length === 1) return 10 ** (g[0]! / 20);
  const pos = clamp(timeSec / curve.step, 0, g.length - 1);
  const i = Math.floor(pos);
  const frac = pos - i;
  const db = g[i]! + ((g[Math.min(g.length - 1, i + 1)] ?? g[i]!) - g[i]!) * frac;
  return 10 ** (db / 20);
}
