/**
 * The one entry point that puts a playing element behind the equalizer. Call it from any binding
 * point; it does nothing while the equalizer is off, so users who never touch it keep the plain
 * element path.
 */

import {
  acquireStyledGraph,
  disposeMesGraph,
  getStyledContext,
  peekAnalyserGraph,
} from "@/audioAnalyserGraph";
import { isEqualizerEnabled, onEqualizerChange } from "./eqChain";
import { elementSource, isStyleSafeElement } from "./eqSafeSource";
import { startEqualizerSync } from "./eqSync";

/** Verdict per element, keyed by what it was judged on, so a per-frame caller does no URL parsing. */
const verdicts = new WeakMap<HTMLMediaElement, string>();
/** Elements this module has routed; each carries a play listener that resumes the context. */
const styled = new WeakSet<HTMLMediaElement>();
const bound = new Set<HTMLMediaElement>();
/** Elements turned away while the styled context was suspended; retried once it runs. */
const waiting = new Set<HTMLMediaElement>();
const watchedContexts = new WeakSet<AudioContext>();
/** Elements that sat in the document when routed; the sweep frees them once they leave it. */
const swept = new Map<HTMLMediaElement, number>();
let sweepTimer = 0;
const SWEEP_MS = 15_000;

function sweep(): void {
  for (const [el, misses] of swept) {
    if (el.isConnected || !el.paused) {
      swept.set(el, 0);
    } else if (misses >= 1) {
      swept.delete(el);
      disposeMesGraph(el);
    } else {
      swept.set(el, misses + 1);
    }
  }
  if (swept.size === 0) {
    window.clearInterval(sweepTimer);
    sweepTimer = 0;
  }
}

function track(el: HTMLMediaElement): void {
  if (!el.isConnected || swept.has(el)) return;
  swept.set(el, 0);
  if (!sweepTimer) sweepTimer = window.setInterval(sweep, SWEEP_MS);
}

/**
 * A new context starts suspended and nothing else retries an element turned away meanwhile, so
 * turning the equalizer on mid-track did nothing until the next load or play.
 */
function retryWhenRunning(ctx: AudioContext, el: HTMLMediaElement): void {
  waiting.add(el);
  if (watchedContexts.has(ctx)) return;
  watchedContexts.add(ctx);
  ctx.addEventListener("statechange", () => {
    if (ctx.state !== "running") return;
    const retry = [...waiting];
    waiting.clear();
    for (const w of retry) void ensureStyledOutput(w);
  });
}

/** True when `el` now plays through a graph that carries the equalizer. */
export function ensureStyledOutput(el: HTMLMediaElement): boolean {
  startEqualizerSync();
  if (!isEqualizerEnabled()) return false;
  const existing = peekAnalyserGraph(el);
  if (existing && !existing.tappedStream) {
    // A swept element that came back and played was rebuilt outside this module; sweep it again.
    if (styled.has(el)) track(el);
    return true;
  }

  const src = elementSource(el);
  if (!src) return false;
  const key = `${src}|${el.crossOrigin}`;
  if (verdicts.get(el) === key) return false;
  if (!isStyleSafeElement(el)) {
    verdicts.set(el, key);
    return false;
  }

  try {
    // A suspended context would swallow the element's audio for good (MES routing is permanent),
    // so an element is only routed once the context is demonstrably running.
    const ctx = getStyledContext();
    if (ctx.state !== "running") {
      retryWhenRunning(ctx, el);
      void ctx.resume();
      return false;
    }
    const graph = acquireStyledGraph(el, ctx);
    if (!graph) return false;
    track(el);
    if (!styled.has(el)) {
      styled.add(el);
      el.addEventListener("play", () => void graph.ctx.resume());
    }
    return true;
  } catch {
    return false;
  }
}

/** Styles `el` whenever it loads a source, and as soon as the equalizer turns on. For elements outside the leveler. */
export function bindStyledOutput(el: HTMLMediaElement): () => void {
  const run = () => void ensureStyledOutput(el);
  const events = ["loadstart", "loadedmetadata", "play"] as const;
  for (const e of events) el.addEventListener(e, run);
  bound.add(el);
  run();
  return () => {
    for (const e of events) el.removeEventListener(e, run);
    bound.delete(el);
  };
}

onEqualizerChange(() => {
  for (const el of bound) void ensureStyledOutput(el);
});

export function disposeStyledOutput(el: HTMLMediaElement): void {
  swept.delete(el);
  bound.delete(el);
  waiting.delete(el);
  disposeMesGraph(el);
}
