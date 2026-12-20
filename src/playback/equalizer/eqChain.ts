/** One equalizer chain per Web Audio graph: preamp, 10 filters, optional night compressor, limiter. */

import {
  EQ_BANDS_HZ,
  FLAT_RENDER_STATE,
  eqRenderState,
  eqShapesSound,
  type EqRenderState,
  type EqualizerSettings,
} from "./eqPresets";
import type { EqProfileId } from "./eqProfiles";
import { EQ_PEAK_Q, solveFilterGains } from "./eqSolve";
import { eqCompareState, NIGHT_TRIM_DB } from "./eqLoudness";

export type EqChain = {
  input: AudioNode;
  output: AudioNode;
  setState: (state: EqRenderState, immediate?: boolean) => void;
  dispose: () => void;
};

/** About 30 ms: long enough that switching presets never clicks, short enough to feel instant. */
const SMOOTH_TAU_SEC = 0.03;
/**
 * Chromium's compressor makeup gain, measured offline at 48 kHz, is +0.7 dB on pink noise at
 * -14 dB RMS, +2.35 at -18 and +4.3 at -30 (the trim is NIGHT_TRIM_DB). The limiter adds +1.14 dB
 * to everything, even far below its threshold.
 */
const LIMITER_TRIM_DB = -1.14;
const dbToLinear = (db: number) => Math.pow(10, db / 20);

const chains = new Set<EqChain>();
let current: EqRenderState = FLAT_RENDER_STATE;
let currentProfile: EqProfileId = "videos";
let comparing = false;
const listeners = new Set<() => void>();

/** Whether elements should be routed through the equalizer at all. */
export function isEqualizerEnabled(): boolean {
  return eqShapesSound(current);
}

export function onEqualizerChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** What the chains play: `current`, or the level-matched original while Compare is held. */
function playing(): EqRenderState {
  return comparing ? eqCompareState(current) : current;
}

/** The mode whose equalizer this window's chains play; drafts of the other one stay silent here. */
export function playingEqualizerProfile(): EqProfileId {
  return currentProfile;
}

export function applyEqualizerProfile(profile: EqProfileId, settings: EqualizerSettings): void {
  currentProfile = profile;
  applyEqualizer(settings);
}

export function applyEqualizer(settings: EqualizerSettings): void {
  const next = eqRenderState(settings);
  const wasOn = isEqualizerEnabled();
  current = next;
  const state = playing();
  for (const chain of chains) chain.setState(state);
  if (wasOn !== isEqualizerEnabled()) for (const fn of listeners) fn();
}

/** Hold to compare: routing stays as it is, only the chains swap to the original at matched loudness. */
export function setEqualizerCompare(on: boolean): void {
  if (comparing === on) return;
  comparing = on;
  const state = playing();
  for (const chain of chains) chain.setState(state);
}

export function createEqChain(ctx: BaseAudioContext): EqChain {
  const preamp = ctx.createGain();
  // Peaking at the ends too: a 32 Hz low shelf only reaches half its gain at 32 Hz, so it needed
  // twice the boost and kept climbing below 20 Hz, where nothing is audible but the headroom goes.
  const filters = EQ_BANDS_HZ.map((hz) => {
    const f = ctx.createBiquadFilter();
    f.type = "peaking";
    f.frequency.value = hz;
    f.Q.value = EQ_PEAK_Q;
    f.gain.value = 0;
    return f;
  });
  const night = ctx.createDynamicsCompressor();
  const nightTrim = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  const limiterTrim = ctx.createGain();
  limiter.attack.value = 0.003;
  limiter.release.value = 0.1;
  limiter.knee.value = 0;

  const nodes: AudioNode[] = [preamp, ...filters, night, nightTrim, limiter, limiterTrim];
  nodes.reduce((from, to) => from.connect(to));

  const set = (p: AudioParam, v: number, immediate: boolean) => {
    if (immediate) p.value = v;
    else p.setTargetAtTime(v, ctx.currentTime, SMOOTH_TAU_SEC);
  };

  const setState = (s: EqRenderState, immediate = false) => {
    set(preamp.gain, dbToLinear(s.preampDb), immediate);
    const filterGains = solveFilterGains(s.gains, ctx.sampleRate);
    filters.forEach((f, i) => set(f.gain, filterGains[i] ?? 0, immediate));
    // A compressor at ratio 1 passes audio untouched, so "off" is a parameter state, not a rewire.
    set(night.threshold, s.compress ? -24 : 0, immediate);
    set(night.knee, s.compress ? 20 : 0, immediate);
    set(night.ratio, s.compress ? 2.5 : 1, immediate);
    night.attack.value = 0.01;
    night.release.value = 0.25;
    set(nightTrim.gain, s.compress ? dbToLinear(NIGHT_TRIM_DB) : 1, immediate);
    // With the makeup trimmed the steady ceiling lands near -1.9 dBFS; the rest of the room is for
    // the overshoot this compressor lets through, since it is not a brickwall.
    set(limiter.threshold, s.limit ? -2 : 0, immediate);
    set(limiter.ratio, s.limit ? 20 : 1, immediate);
    set(limiterTrim.gain, s.limit ? dbToLinear(LIMITER_TRIM_DB) : 1, immediate);
  };

  const chain: EqChain = {
    input: preamp,
    output: limiterTrim,
    setState,
    dispose() {
      chains.delete(chain);
      try {
        for (const n of nodes) n.disconnect();
      } catch {
        /* already disconnected */
      }
    },
  };
  setState(playing(), true);
  chains.add(chain);
  return chain;
}
