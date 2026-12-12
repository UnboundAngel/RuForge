import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { invoke } from "@tauri-apps/api/core";
import { setMediaLevelGain } from "@/applyMediaOutputState";
import { getPlaybackMediaElement, subscribePlaybackMediaElement } from "@/lib/playbackMediaElement";
import { ensureStyledOutput } from "@/playback/equalizer/styledOutput";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { VolumeLevelingMode } from "@/store/types";
import { curveGainAt, type LevelingCurve, type LoudnessProfile } from "./levelingCurve";
import {
  UNMEASURED_GAIN,
  levelingCurveFor,
  levelingGainNow,
  loadLoudnessProfile,
  localPathFromSrc,
  peekLoudnessProfile,
  prefetchLoudnessProfile,
  readLevelingMode,
} from "./loudnessProfiles";

export { prefetchLoudnessProfile };

const TICK_MS = 50;
/** Follows the curve. Short enough to track bursts the curve cuts ahead of. */
const FOLLOW_TAU_SEC = 0.25;
/** A profile that lands mid-play (first play of a file) fades in instead of jumping. */
const ARRIVAL_TAU_SEC = 1.2;
/**
 * A file with no cached profile starts silent this long while the lookup runs. A cached lookup is
 * a disk read that lands well inside it; an unmeasured file then starts at `UNMEASURED_GAIN`.
 */
const HOLD_MS = 250;
const MEDIA_EVENTS = ["loadstart", "seeking", "play"] as const;
const RETRY_MS = 10_000;
const RETRY_LIMIT = 3;

/**
 * Sets a preloaded element's leveling gain before it starts, from the cached profile, so a
 * crossfade or gapless hand-off never plays its first moments unleveled.
 */
export function primeVolumeLeveling(el: HTMLMediaElement, path: string): void {
  prefetchLoudnessProfile(path);
  setMediaLevelGain(el, levelingGainNow(path, el.currentTime || 0));
  ensureStyledOutput(el);
}

/**
 * Drives the leveling gain of whatever element `getEl` returns, from that file's loudness
 * profile, until the returned cleanup runs. The getter is read every tick, so element swaps
 * (audio and video share one ref in the mini player) need no wiring; `subscribe` lets a
 * registry report a swap at once instead of on the next tick.
 */
export function attachVolumeLeveler(
  getEl: () => HTMLMediaElement | null,
  subscribe?: (onChange: () => void) => () => void,
): () => void {
  let el: HTMLMediaElement | null = null;
  let src = "";
  let path: string | null = null;
  let curve: LevelingCurve | null = null;
  /** `undefined` until a lookup lands, and after one fails: the file plays at `UNMEASURED_GAIN`. */
  let profile: LoudnessProfile | null | undefined;
  let mode = readLevelingMode();
  let applied = 1;
  let tau = FOLLOW_TAU_SEC;
  let lastTick = performance.now();
  let request = 0;
  /** Set while a new file waits on its first lookup; it stays silent until then or `HOLD_MS`. */
  let holdSince: number | null = null;

  const rebuild = () => {
    curve = levelingCurveFor(profile ?? null, mode);
  };

  const fetchProfile = (media: HTMLMediaElement, filePath: string, attempt = 0) => {
    const id = ++request;
    void loadLoudnessProfile(filePath).then((p) => {
      if (id !== request || media !== el) return;
      if (p === undefined && attempt < RETRY_LIMIT) {
        // Locked by the downloader or antivirus, or ffmpeg still installing: try again while it plays.
        window.setTimeout(() => {
          if (id === request && media === el) fetchProfile(media, filePath, attempt + 1);
        }, RETRY_MS);
      }
      // Inside the hold nothing has been heard yet, so the real gain can land at once.
      const held = holdSince != null && performance.now() - holdSince < HOLD_MS;
      holdSince = null;
      if (!p && !profile && !held) return;
      profile = p;
      rebuild();
      tau = held || media.paused || media.currentTime < 0.5 ? 0 : ARRIVAL_TAU_SEC;
      tick();
    });
  };

  const load = (media: HTMLMediaElement) => {
    src = media.currentSrc;
    path = localPathFromSrc(src);
    profile = undefined;
    curve = null;
    holdSince = null;
    request++;
    tau = 0;
    if (!path || mode === "off") return;
    const cached = peekLoudnessProfile(path);
    if (cached === undefined) {
      holdSince = performance.now();
      fetchProfile(media, path);
      return;
    }
    profile = cached;
    rebuild();
    // A cached miss may be measurable now (finished downloading, or background leveling got to it).
    if (!cached) fetchProfile(media, path);
  };

  // A crossfade hands the registry the incoming track while the outgoing one keeps playing.
  // Resetting the outgoing element to gain 1 there made a leveled-down track jump to full
  // volume for its whole fade-out, so it keeps its own curve until it stops.
  let trail: { el: HTMLMediaElement; src: string; curve: LevelingCurve | null; applied: number } | null = null;

  const tickTrail = (dt: number) => {
    if (!trail) return;
    const t = trail.el;
    if (t === el || t.paused || t.currentSrc !== trail.src) {
      if (t !== el) setMediaLevelGain(t, 1);
      trail = null;
      return;
    }
    const target = trail.curve ? curveGainAt(trail.curve, t.currentTime) : 1;
    trail.applied += (target - trail.applied) * (1 - Math.exp(-dt / FOLLOW_TAU_SEC));
    setMediaLevelGain(t, trail.applied);
  };

  const targetGain = (media: HTMLMediaElement, now: number): number => {
    if (mode === "off" || !path) return 1;
    if (holdSince != null) return now - holdSince < HOLD_MS ? 0 : UNMEASURED_GAIN;
    if (profile === undefined) return UNMEASURED_GAIN;
    return curve ? curveGainAt(curve, media.currentTime) : 1;
  };

  const onMediaEvent = (e: Event) => {
    // Gain follows the curve with a lag; after a jump it must land on the new spot at once.
    if (e.type === "seeking") tau = 0;
    tick();
  };

  const bind = (next: HTMLMediaElement | null, prev: HTMLMediaElement | null) => {
    for (const type of MEDIA_EVENTS) {
      prev?.removeEventListener(type, onMediaEvent);
      next?.addEventListener(type, onMediaEvent);
    }
  };

  function tick() {
    const now = performance.now();
    const dt = (now - lastTick) / 1000;
    lastTick = now;
    const next = getEl();
    if (next !== el) {
      if (el && !el.paused && el.currentSrc && el.currentSrc === src) {
        if (trail && trail.el !== el) setMediaLevelGain(trail.el, 1);
        trail = { el, src, curve, applied };
      } else if (el) {
        setMediaLevelGain(el, 1);
      }
      bind(next, el);
      el = next;
      src = "";
      path = null;
      curve = null;
      profile = undefined;
      holdSince = null;
      request++;
    }
    tickTrail(dt);
    if (!el) return;
    ensureStyledOutput(el);
    if (el.currentSrc !== src) load(el);
    const target = targetGain(el, now);
    if (tau <= 0) {
      applied = target;
      tau = FOLLOW_TAU_SEC;
    } else {
      applied += (target - applied) * (1 - Math.exp(-dt / tau));
      if (Math.abs(target - applied) < 0.002) tau = FOLLOW_TAU_SEC;
    }
    setMediaLevelGain(el, applied);
  }

  tick();
  // A timer, not rAF: music keeps playing with the window hidden, and audible pages are exempt
  // from background timer throttling.
  const timer = window.setInterval(tick, TICK_MS);
  const unsubEl = subscribe?.(tick);
  const unsubMode = useRuforgeStore.subscribe((s) => {
    const nextMode = s.settings.volumeLeveling ?? "dynamic";
    if (nextMode === mode) return;
    const wasOff = mode === "off";
    mode = nextMode;
    if (wasOff && el) {
      // Leveling was off when this file loaded, so it never looked the profile up.
      src = el.currentSrc;
      path = localPathFromSrc(src);
      profile = path ? peekLoudnessProfile(path) : undefined;
      if (path && !profile) fetchProfile(el, path);
    }
    if (nextMode === "off") holdSince = null;
    rebuild();
  });

  return () => {
    window.clearInterval(timer);
    unsubEl?.();
    unsubMode();
    request++;
    bind(null, el);
    if (el) setMediaLevelGain(el, 1);
    if (trail) setMediaLevelGain(trail.el, 1);
    trail = null;
  };
}

let mainStarted = false;

/** Main window: levels whichever element the playback registry holds (player video or music). */
export function startMainVolumeLeveler(): void {
  if (mainStarted) return;
  mainStarted = true;
  attachVolumeLeveler(getPlaybackMediaElement, subscribePlaybackMediaElement);
  const syncAuto = (mode: VolumeLevelingMode) =>
    void invoke("loudness_set_auto", { enabled: mode !== "off" }).catch(() => {});
  let mode = readLevelingMode();
  syncAuto(mode);
  useRuforgeStore.subscribe((s) => {
    const next = s.settings.volumeLeveling ?? "dynamic";
    if (next === mode) return;
    mode = next;
    syncAuto(next);
  });
}

/** For players that keep their own element outside the playback registry (the pop-out mini player). */
export function useVolumeLeveler(ref: RefObject<HTMLMediaElement | null>): void {
  const poke = useRef<(() => void) | null>(null);
  useEffect(
    () =>
      attachVolumeLeveler(
        () => ref.current,
        (fn) => {
          poke.current = fn;
          return () => {
            poke.current = null;
          };
        },
      ),
    [ref],
  );
  // A keyed autoplay element can start within one tick of mounting; claim it at commit instead.
  useLayoutEffect(() => poke.current?.());
}
