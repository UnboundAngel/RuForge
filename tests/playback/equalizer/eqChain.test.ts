import { describe, expect, it } from "vitest";
import { applyEqualizer, createEqChain, isEqualizerEnabled, setEqualizerCompare } from "../../../src/playback/equalizer/eqChain";
import { eqLoudnessDb } from "../../../src/playback/equalizer/eqLoudness";
import { DEFAULT_EQUALIZER, eqRenderState } from "../../../src/playback/equalizer/eqPresets";

type FakeParam = { value: number; setTargetAtTime: (v: number) => void };

function param(): FakeParam {
  const p: FakeParam = { value: 0, setTargetAtTime: (v) => (p.value = v) };
  return p;
}

function fakeNode<T extends object>(params: T) {
  return { ...params, connect: (to: unknown) => to, disconnect: () => {} };
}

/** Just enough of a context to build a chain; gain nodes are kept in creation order. */
function fakeContext() {
  const gainNodes: { gain: FakeParam }[] = [];
  const ctx = {
    sampleRate: 48000,
    currentTime: 0,
    createGain: () => {
      const n = fakeNode({ gain: param() });
      gainNodes.push(n);
      return n;
    },
    createBiquadFilter: () => fakeNode({ type: "", frequency: param(), Q: param(), gain: param() }),
    createDynamicsCompressor: () =>
      fakeNode({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }),
  };
  return { ctx: ctx as unknown as BaseAudioContext, gainNodes };
}

const db = (linear: number) => 20 * Math.log10(linear);
const on = { ...DEFAULT_EQUALIZER, enabled: true };

describe("chain trims", () => {
  function trimsFor(settings: typeof on) {
    const { ctx, gainNodes } = fakeContext();
    const chain = createEqChain(ctx);
    chain.setState(eqRenderState(settings), true);
    const [, nightTrim, limiterTrim] = gainNodes;
    expect(chain.output).toBe(limiterTrim);
    return { night: db(nightTrim!.gain.value), limiter: db(limiterTrim!.gain.value) };
  }

  it("cancels the limiter makeup only while the limiter is engaged", () => {
    expect(trimsFor(on)).toEqual({ night: 0, limiter: 0 });
    const boosted = trimsFor({ ...on, preset: "bass-booster" });
    expect(boosted.limiter).toBeCloseTo(-1.14);
    expect(boosted.night).toBe(0);
  });

  it("swaps to the level-matched original while comparing, and back", () => {
    const { ctx, gainNodes } = fakeContext();
    const chain = createEqChain(ctx);
    const settings = { ...on, preset: "custom" as const, custom: Array(10).fill(3) };
    applyEqualizer(settings);
    const preamp = () => db(gainNodes[0]!.gain.value);
    expect(preamp()).toBeCloseTo(-1);
    setEqualizerCompare(true);
    expect(preamp()).toBeCloseTo(eqLoudnessDb(eqRenderState(settings)), 1);
    expect(isEqualizerEnabled()).toBe(true);
    setEqualizerCompare(false);
    expect(preamp()).toBeCloseTo(-1);
    chain.dispose();
    applyEqualizer(DEFAULT_EQUALIZER);
  });

  it("trims Night Mode by 2.5 dB only while it compresses", () => {
    const night = trimsFor({ ...on, preset: "night-mode" });
    expect(night.night).toBeCloseTo(-2.5);
    expect(night.limiter).toBeCloseTo(-1.14);
  });
});
