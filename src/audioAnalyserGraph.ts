/** Web Audio tap for audio-only LED visualizer (WebView-safe, MES reuse). */

import { stepBandRange, type BandRange } from "@/lib/islandBandRange";
import { createEqChain, isEqualizerEnabled, type EqChain } from "@/playback/equalizer/eqChain";
import { isStyleSafeElement } from "@/playback/equalizer/eqSafeSource";

export type AnalyserGraph = {
  ctx: AudioContext;
  analyser: AnalyserNode;
  source: AudioNode;
  /** Sits between source and analyser; used to duck audio during scrub seeks without touching el.volume. */
  gain: GainNode;
  /** Equalizer between gain and analyser, so visualizers see the styled sound. Null for capture taps, which cannot be processed. */
  eq: EqChain | null;
  freqData: Uint8Array;
  tappedStream: boolean;
};

const graphs = new WeakMap<HTMLMediaElement, AnalyserGraph>();
const mesAlreadyAttached = new WeakSet<HTMLMediaElement>();
const mediaElementSources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
const mediaStreamSources = new WeakMap<HTMLMediaElement, MediaStreamAudioSourceNode>();
const acquireHooks = new Set<(el: HTMLMediaElement) => void>();

export function onAnalyserGraphAcquired(fn: (el: HTMLMediaElement) => void): () => void {
  acquireHooks.add(fn);
  return () => acquireHooks.delete(fn);
}

function notifyAnalyserGraphAcquired(el: HTMLMediaElement): void {
  for (const fn of acquireHooks) fn(el);
}

type CaptureCapable = HTMLMediaElement & {
  captureStream?: () => MediaStream;
  mozCaptureStream?: () => MediaStream;
};

function createAudioContext(): AudioContext {
  const w = window as Window & { webkitAudioContext?: typeof AudioContext };
  const Ctor = window.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) throw new Error("AudioContext unavailable");
  const ctx = new Ctor();
  return ctx;
}

function captureElementStream(el: HTMLMediaElement): MediaStream | null {
  const cap = el as CaptureCapable;
  try {
    return cap.captureStream?.() ?? cap.mozCaptureStream?.() ?? null;
  } catch {
    return null;
  }
}

function buildAnalyser(ctx: AudioContext): AnalyserNode {
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.2;
  analyser.minDecibels = -85;
  analyser.maxDecibels = -8;
  return analyser;
}

function wireGraph(
  el: HTMLMediaElement,
  ctx: AudioContext,
  source: AudioNode,
  analyser: AnalyserNode,
  tappedStream: boolean,
): AnalyserGraph {
  const gain = ctx.createGain();
  gain.gain.value = 1;
  const eq = tappedStream ? null : createEqChain(ctx);
  source.connect(gain);
  if (eq) {
    gain.connect(eq.input);
    eq.output.connect(analyser);
  } else {
    gain.connect(analyser);
  }
  if (!tappedStream) {
    analyser.connect(ctx.destination);
  }
  const graph: AnalyserGraph = {
    ctx,
    analyser,
    source,
    gain,
    eq,
    freqData: new Uint8Array(analyser.frequencyBinCount),
    tappedStream,
  };
  graphs.set(el, graph);
  void ctx.resume();
  return graph;
}

/**
 * connect() on an existing edge is a no-op, so this only fills in missing links. Tearing the
 * chain down first cut the audio of a playing element for a moment: every visualizer mount,
 * track swap and crossfade hand-off clicked on the track still sounding.
 */
function reconnectExistingGraph(g: AnalyserGraph): AnalyserGraph {
  g.source.connect(g.gain);
  if (g.eq) {
    g.gain.connect(g.eq.input);
    g.eq.output.connect(g.analyser);
  } else {
    g.gain.connect(g.analyser);
  }
  if (!g.tappedStream) {
    g.analyser.connect(g.ctx.destination);
  }
  void g.ctx.resume();
  return g;
}

let styledCtx: AudioContext | null = null;

/**
 * One context for every element the equalizer styles (previews and hover cards come and go, and
 * each context is a hardware-backed resource). Resumed whenever the system suspends it.
 */
export function getStyledContext(): AudioContext {
  if (styledCtx && styledCtx.state !== "closed") return styledCtx;
  const ctx = createAudioContext();
  ctx.addEventListener("statechange", () => {
    if (ctx.state === "suspended") void ctx.resume();
  });
  styledCtx = ctx;
  return ctx;
}

function tryMediaElementGraph(el: HTMLMediaElement, sharedCtx?: AudioContext): AnalyserGraph | null {
  const existing = graphs.get(el);
  if (existing && existing.ctx.state !== "closed") {
    return reconnectExistingGraph(existing);
  }

  if (mesAlreadyAttached.has(el)) {
    return rewireParkedSource(el);
  }

  const ctx = sharedCtx ?? createAudioContext();
  const analyser = buildAnalyser(ctx);

  try {
    const source = ctx.createMediaElementSource(el);
    mesAlreadyAttached.add(el);
    mediaElementSources.set(el, source);
    return wireGraph(el, ctx, source, analyser, false);
  } catch {
    if (!sharedCtx) void ctx.close();
    return null;
  }
}

/**
 * Routes `el` through a MES graph on the shared context so the equalizer can style it. The caller
 * has already checked the source is readable (`isStyleSafeElement`); a capture tap is replaced
 * because it cannot be processed.
 */
export function acquireStyledGraph(el: HTMLMediaElement, ctx: AudioContext): AnalyserGraph | null {
  const existing = graphs.get(el);
  if (existing && existing.ctx.state !== "closed") {
    if (!existing.tappedStream) return existing;
    releaseAnalyserGraph(el, true);
  }
  return finishAcquire(el, tryMediaElementGraph(el, ctx));
}

/** A disposed element keeps its source, since createMediaElementSource works only once per element. */
function rewireParkedSource(el: HTMLMediaElement): AnalyserGraph | null {
  const source = mediaElementSources.get(el);
  if (!source || source.context.state === "closed") return null;
  const ctx = source.context as AudioContext;
  return wireGraph(el, ctx, source, buildAnalyser(ctx), false);
}

/**
 * For elements that are probably gone for good (a finished preview, a card that left the page).
 * The nodes are freed but the source stays parked on the element, so if an owner plays it again
 * the first play rebuilds a graph instead of leaving it silent forever. The only new reference is
 * a listener on the element itself, so one that really is gone can still be collected.
 */
export function disposeMesGraph(el: HTMLMediaElement): void {
  const g = graphs.get(el);
  if (!g || g.tappedStream) return;
  try {
    g.source.disconnect();
    g.gain.disconnect();
    g.eq?.dispose();
    g.analyser.disconnect();
  } catch {
    /* already disconnected */
  }
  graphs.delete(el);
  // Closing would kill the parked source for good; a suspended context holds no audio device.
  if (g.ctx !== styledCtx) void g.ctx.suspend().catch(() => {});
  el.addEventListener("play", () => reviveParkedElement(el), { once: true });
}

function reviveParkedElement(el: HTMLMediaElement): void {
  if (peekAnalyserGraph(el)) return;
  finishAcquire(el, tryMediaElementGraph(el));
}

function tryCaptureStreamGraph(el: HTMLMediaElement): AnalyserGraph | null {
  const stream = captureElementStream(el);
  if (!stream || stream.getAudioTracks().length === 0) return null;

  const ctx = createAudioContext();
  const analyser = buildAnalyser(ctx);
  const source = ctx.createMediaStreamSource(stream);
  mediaStreamSources.set(el, source);
  return wireGraph(el, ctx, source, analyser, true);
}

/** Returns the graph for `el` if one already exists, without creating one. */
export function peekAnalyserGraph(el: HTMLMediaElement): AnalyserGraph | null {
  const existing = graphs.get(el);
  if (existing && existing.ctx.state !== "closed") return existing;
  return null;
}

function finishAcquire(el: HTMLMediaElement, graph: AnalyserGraph | null): AnalyserGraph | null {
  if (graph) notifyAnalyserGraphAcquired(el);
  return graph;
}

/**
 * Video taps first (the element keeps playing directly), unless the equalizer is on and the source
 * is readable: then it must run through the graph to be styled. An element with a parked source
 * plays only through that source, so a tap would leave it silent.
 */
function routesThroughMes(el: HTMLMediaElement): boolean {
  if (el instanceof HTMLAudioElement || mesAlreadyAttached.has(el)) return true;
  return isEqualizerEnabled() && isStyleSafeElement(el);
}

/** Audio: media-element tap first. Keeps context open on soft release for MES reuse. */
export function acquireAnalyserGraph(el: HTMLMediaElement): AnalyserGraph | null {
  const existing = graphs.get(el);
  if (existing && existing.ctx.state !== "closed") {
    return finishAcquire(el, reconnectExistingGraph(existing));
  }

  try {
    if (routesThroughMes(el)) {
      const mes = tryMediaElementGraph(el);
      if (mes) return finishAcquire(el, mes);
      return finishAcquire(el, tryCaptureStreamGraph(el));
    }

    const fromStream = tryCaptureStreamGraph(el);
    if (fromStream) return finishAcquire(el, fromStream);
    return finishAcquire(el, tryMediaElementGraph(el));
  } catch (err) {
    console.warn("[RuForge] acquireAnalyserGraph failed", err);
    return null;
  }
}

export function acquireAnalyserGraphMediaElement(el: HTMLMediaElement): AnalyserGraph | null {
  releaseAnalyserGraph(el, true);
  return finishAcquire(el, tryMediaElementGraph(el));
}

export function acquireAnalyserGraphCaptureStream(el: HTMLMediaElement): AnalyserGraph | null {
  releaseAnalyserGraph(el, true);
  return finishAcquire(el, tryCaptureStreamGraph(el));
}

/**
 * Capture-stream graphs: soft release (default) disconnects the nodes, hard release closes the
 * context (new file / teardown).
 *
 * MES-based graphs (`tappedStream === false`) are never torn down: once an element is routed
 * through `createMediaElementSource`, that routing is permanent for the element's lifetime.
 * Closing the context would silence the element forever and `createMediaElementSource` cannot
 * be called again, so release only makes sure the chain still reaches the speakers.
 */
export function releaseAnalyserGraph(el: HTMLMediaElement, closeContext = false): void {
  const g = graphs.get(el);
  if (!g) return;

  // The element outlives visualizer mounts and plays only through this chain, so it stays wired.
  if (!g.tappedStream) {
    reconnectExistingGraph(g);
    return;
  }

  try {
    g.source.disconnect();
    g.gain.disconnect();
    g.analyser.disconnect();
  } catch {
    /* already disconnected */
  }

  if (closeContext) {
    graphs.delete(el);
    mediaStreamSources.delete(el);
    mediaElementSources.delete(el);
    mesAlreadyAttached.delete(el);
    try {
      void g.ctx.close();
    } catch {
      /* already closed */
    }
  }
}

/** Reconnect an existing MES graph to ctx.destination (idempotent backstop before play). */
export function reconnectAnalyserPlaybackRoute(el: HTMLMediaElement): boolean {
  const g = peekAnalyserGraph(el);
  if (!g || g.tappedStream || g.ctx.state === "closed") return false;
  reconnectExistingGraph(g);
  return true;
}

let fadeCompanion: HTMLMediaElement | null = null;

/**
 * The track still fading out under a crossfade. The live element starts that fade near silent,
 * so visualizers that read only it dropped out at the hand-off and missed the tail entirely.
 */
export function setAnalyserFadeCompanion(el: HTMLMediaElement | null): void {
  fadeCompanion = el;
}

/** The live spectrum, with the fading track folded in per bin while one is playing. */
function readBins(graph: AnalyserGraph): Uint8Array {
  graph.analyser.getByteFrequencyData(graph.freqData);
  const bins = graph.freqData;
  const companion = fadeCompanion;
  if (!companion || companion.paused) return bins;
  const other = peekAnalyserGraph(companion);
  if (!other || other === graph || other.freqData.length !== bins.length) return bins;
  other.analyser.getByteFrequencyData(other.freqData);
  const extra = other.freqData;
  for (let i = 0; i < bins.length; i++) {
    if (extra[i] > bins[i]) bins[i] = extra[i];
  }
  return bins;
}

/** Bass-weighted loudness 0..1 from frequency bins (no silence gate). */
export function readSmoothedLoudness(graph: AnalyserGraph, gain = 1): number {
  const bins = readBins(graph);
  const n = bins.length;
  const cutoff = Math.floor(n * 0.7);
  if (cutoff < 1) return 0;

  let sumSq = 0;
  for (let i = 0; i < cutoff; i++) {
    const v = bins[i] / 255;
    sumSq += v * v;
  }
  const rms = Math.sqrt(sumSq / cutoff);
  return Math.min(1, Math.pow(rms, 0.5) * 2.4 * gain);
}

/** Per-bar levels from frequency bins, normalized 0..1 (no silence gate). */
export function readLedBandLevels(
  graph: AnalyserGraph,
  out: number[],
  gain = 1,
): void {
  const bins = readBins(graph);
  const step = Math.max(1, Math.floor(bins.length / out.length));

  for (let i = 0; i < out.length; i++) {
    const start = i * step;
    const end = Math.min(bins.length, start + step);
    let peak = 0;
    let sum = 0;
    const n = Math.max(1, end - start);
    for (let j = start; j < end; j++) {
      const v = bins[j] / 255;
      sum += v;
      if (v > peak) peak = v;
    }
    const avg = sum / n;
    const raw = Math.max(peak, avg * 1.2);
    out[i] = Math.min(1, Math.pow(raw, 0.42) * 3.1 * gain);
  }
}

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
