/** Band layout, preset curves and the pure math behind the equalizer. No Web Audio in here. */

export const EQ_BANDS_HZ = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;
export const EQ_BAND_COUNT = EQ_BANDS_HZ.length;
export const EQ_GAIN_MIN_DB = -12;
export const EQ_GAIN_MAX_DB = 12;

export type EqPresetId =
  | "flat"
  | "bass-booster"
  | "bass-reducer"
  | "treble-booster"
  | "treble-reducer"
  | "vocal-booster"
  | "loudness"
  | "small-speakers"
  | "spoken-word"
  | "night-mode"
  | "acoustic"
  | "classical"
  | "dance"
  | "deep"
  | "electronic"
  | "hip-hop"
  | "jazz"
  | "latin"
  | "lounge"
  | "piano"
  | "pop"
  | "r-and-b"
  | "rock";

export type EqPresetKey = EqPresetId | "custom";

export type EqualizerSettings = {
  enabled: boolean;
  preset: EqPresetKey;
  /** One dB value per band, `EQ_BAND_COUNT` long. Used while `preset` is "custom". */
  custom: number[];
  /** Index into `EQ_LEVELS`: how hard a preset's curve is pushed. Custom curves ignore it. */
  level: number;
  /** The preset the custom curve was dragged out of, so Reset can go back to it. Null when drawn from Flat. */
  customFrom: EqPresetId | null;
};

export const EQ_LEVELS = [
  { label: "Subtle", scale: 0.5 },
  { label: "Normal", scale: 1 },
  { label: "Strong", scale: 1.5 },
  { label: "Max", scale: 2 },
] as const;
const EQ_DEFAULT_LEVEL = 1;

export type EqPreset = {
  id: EqPresetId;
  label: string;
  /** dB per band, `EQ_BANDS_HZ` order. */
  gains: readonly number[];
  /** Night Mode only: gentle compression that narrows the dynamic range. */
  compress?: boolean;
};

//                                       32  64 125 250 500  1k  2k  4k  8k 16k
export const EQ_PRESETS: readonly EqPreset[] = [
  { id: "flat", label: "Flat", gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // Bass curves stop by 250 Hz: 200-400 Hz is where boost turns into mud instead of weight.
  { id: "bass-booster", label: "Bass Booster", gains: [6, 6, 3, 0, 0, 0, 0, 0, 0, 0] },
  { id: "bass-reducer", label: "Bass Reducer", gains: [-6, -6, -3, 0, 0, 0, 0, 0, 0, 0] },
  { id: "treble-booster", label: "Treble Booster", gains: [0, 0, 0, 0, 0, 1, 2, 4, 5, 6] },
  { id: "treble-reducer", label: "Treble Reducer", gains: [0, 0, 0, 0, 0, -1, -2, -4, -5, -6] },
  { id: "vocal-booster", label: "Vocal Booster", gains: [-2, -3, -3, 1, 4, 4, 3, 2, 0, -1] },
  { id: "loudness", label: "Loudness", gains: [6, 4, 1, 0, -1, -1, 0, 2, 4, 5] },
  { id: "small-speakers", label: "Small Speakers", gains: [0, 3, 5, 2, -1, 0, 0, 1, 1, 0] },
  { id: "spoken-word", label: "Spoken Word", gains: [-4, -3, -1, 0, 2, 4, 4, 3, 1, -1] },
  { id: "night-mode", label: "Night Mode", gains: [2, 2, 1, 0, 0, 0, 1, 1, 1, 0], compress: true },
  { id: "acoustic", label: "Acoustic", gains: [4, 4, 3, 1, 1, 1, 2, 3, 3, 2] },
  { id: "classical", label: "Classical", gains: [2, 1, 0, 0, 0, 0, -1, -2, -1, 1] },
  { id: "dance", label: "Dance", gains: [6, 5, 3, 0, 0, 2, 4, 3, 2, 0] },
  { id: "deep", label: "Deep", gains: [6, 5, 3, 1, 0, -1, -2, -3, -4, -5] },
  { id: "electronic", label: "Electronic", gains: [5, 4, 1, 0, -2, 2, 1, 1, 4, 5] },
  { id: "hip-hop", label: "Hip Hop", gains: [5, 5, 3, 1, -1, -1, 1, 0, 2, 3] },
  { id: "jazz", label: "Jazz", gains: [3, 2, 1, 2, -2, -2, 0, 1, 2, 3] },
  { id: "latin", label: "Latin", gains: [4, 3, 0, 0, -2, -2, -2, 0, 3, 4] },
  { id: "lounge", label: "Lounge", gains: [-3, -2, -1, 2, 3, 2, 0, -1, 2, 1] },
  { id: "piano", label: "Piano", gains: [2, 1, 0, 2, 3, 1, 3, 4, 3, 3] },
  { id: "pop", label: "Pop", gains: [-2, -1, 1, 3, 4, 3, 1, -1, -2, -2] },
  { id: "r-and-b", label: "R&B", gains: [3, 7, 6, 1, -3, -2, 2, 3, 3, 4] },
  { id: "rock", label: "Rock", gains: [5, 4, 3, 1, -1, -1, 1, 3, 4, 5] },
];

const PRESETS_BY_ID = new Map<string, EqPreset>(EQ_PRESETS.map((p) => [p.id, p]));

export const FLAT_GAINS: readonly number[] = EQ_PRESETS[0]!.gains;

export const DEFAULT_EQUALIZER: EqualizerSettings = {
  enabled: false,
  preset: "flat",
  custom: [...FLAT_GAINS],
  level: EQ_DEFAULT_LEVEL,
  customFrom: null,
};

export function clampEqGain(raw: unknown): number {
  const n = typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
  return Math.min(EQ_GAIN_MAX_DB, Math.max(EQ_GAIN_MIN_DB, n));
}

/** Always `EQ_BAND_COUNT` long: extra values dropped, missing or malformed ones are 0 dB. */
export function normalizeEqCurve(raw: unknown): number[] {
  const src = Array.isArray(raw) ? raw : [];
  return Array.from({ length: EQ_BAND_COUNT }, (_, i) => clampEqGain(src[i]));
}

export function isEqPresetId(raw: unknown): raw is EqPresetId {
  return typeof raw === "string" && PRESETS_BY_ID.has(raw);
}

export function normalizeEqualizer(raw: unknown): EqualizerSettings {
  const r = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    enabled: r.enabled === true,
    preset: r.preset === "custom" || isEqPresetId(r.preset) ? r.preset : "flat",
    custom: normalizeEqCurve(r.custom),
    level:
      Number.isInteger(r.level) && (r.level as number) >= 0 && (r.level as number) < EQ_LEVELS.length
        ? (r.level as number)
        : EQ_DEFAULT_LEVEL,
    customFrom: isEqPresetId(r.customFrom) && r.customFrom !== "flat" ? r.customFrom : null,
  };
}

/**
 * Cutting by the whole boost made every boost a cut of everything else: Bass Booster at Max left
 * the bass 1 dB quieter than the original and the treble 11 dB down, which is the muffled sound.
 * Real tracks rarely put their peaks where the boost is, and volume and leveling already turn
 * audio down before it gets here, so a third of the boost plus the limiter keeps peaks under 0 dB.
 * Big boosts are capped at what the limiter can absorb: it is a compressor with a 6 ms lookahead,
 * not a brickwall, and driving 8 dB of bass into it (Bass Booster at Max) made it pump.
 */
const PREAMP_SHARE_OF_BOOST = 1 / 3;
const LIMITER_HEADROOM_DB = 5;

function maxBoostDb(gains: readonly number[]): number {
  let max = 0;
  for (const g of gains) if (g > max) max = g;
  return max;
}

export function eqPreampDb(gains: readonly number[]): number {
  const boost = maxBoostDb(gains);
  if (boost === 0) return 0;
  return -Math.max(boost * PREAMP_SHARE_OF_BOOST, boost - LIMITER_HEADROOM_DB);
}

/** What the audio chain should look like right now. */
export type EqRenderState = {
  gains: readonly number[];
  preampDb: number;
  compress: boolean;
  /** Safety limiter engaged. Off unless something boosts: it squashes peaks a cut-only curve never makes. */
  limit: boolean;
};

export const FLAT_RENDER_STATE: EqRenderState = {
  gains: FLAT_GAINS,
  preampDb: 0,
  compress: false,
  limit: false,
};

export function eqPreset(key: EqPresetKey): EqPreset | null {
  return key === "custom" ? null : (PRESETS_BY_ID.get(key) ?? null);
}

export function eqPresetLabel(key: EqPresetKey): string {
  return eqPreset(key)?.label ?? "Custom";
}

/** Names where a custom curve came from, so it does not read as a blank slate. */
export function eqSettingsLabel(settings: EqualizerSettings): string {
  if (settings.preset !== "custom" || !settings.customFrom) return eqPresetLabel(settings.preset);
  return `Custom (from ${eqPresetLabel(settings.customFrom)})`;
}

/**
 * The settings a drag lands in: the curve becomes custom and remembers which preset it left.
 * A drag that ends back on that preset's curve is no edit, so it stays (or returns to) the preset.
 */
export function eqCustomFrom(settings: EqualizerSettings, custom: number[]): EqualizerSettings {
  const customFrom = settings.preset === "custom" ? settings.customFrom : settings.preset === "flat" ? null : settings.preset;
  const origin = { ...settings, enabled: true, preset: customFrom ?? "flat" } satisfies EqualizerSettings;
  const originCurve = eqCurveOf(origin);
  if (custom.length === originCurve.length && custom.every((g, i) => g === originCurve[i])) return origin;
  return { ...settings, enabled: true, preset: "custom", custom, customFrom };
}

/** Reset: a custom curve goes back to the preset it came from, which keeps it under Custom for later. */
export function eqResetTarget(settings: EqualizerSettings): EqualizerSettings {
  if (settings.preset === "custom") return { ...settings, preset: settings.customFrom ?? "flat" };
  return { ...settings, preset: "flat", level: EQ_DEFAULT_LEVEL };
}

/** The curve `settings` describe, whether or not the equalizer is on. */
export function eqCurveOf(settings: EqualizerSettings): readonly number[] {
  const preset = eqPreset(settings.preset);
  if (!preset) return normalizeEqCurve(settings.custom);
  const scale = EQ_LEVELS[settings.level]?.scale ?? 1;
  if (scale === 1) return preset.gains;
  // Half-dB steps, the same grid a drag lands on, so a scaled preset edits cleanly into Custom.
  return preset.gains.map((g) => clampEqGain(Math.round(g * scale * 2) / 2));
}

export function eqRenderState(settings: EqualizerSettings): EqRenderState {
  if (!settings.enabled) return FLAT_RENDER_STATE;
  const preset = eqPreset(settings.preset);
  const gains = eqCurveOf(settings);
  const compress = preset?.compress === true;
  return { gains, preampDb: eqPreampDb(gains), compress, limit: maxBoostDb(gains) > 0 || compress };
}

/**
 * True when `state` changes the sound. Routing an element through Web Audio is permanent, so an
 * enabled Flat curve must not count: it would reroute every element for nothing.
 */
export function eqShapesSound(state: EqRenderState): boolean {
  return state.compress || state.gains.some((g) => g !== 0);
}
