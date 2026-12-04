import { useEffect, type RefObject } from "react";
import { invoke } from "@tauri-apps/api/core";
import { setMediaLevelGain } from "@/applyMediaOutputState";
import { getPlaybackMediaElement } from "@/lib/playbackMediaElement";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { VolumeLevelingMode } from "@/store/types";
import { buildLevelingCurve, curveGainAt, type LevelingCurve, type LoudnessProfile } from "./levelingCurve";

const PROFILE_MEMO_CAP = 64;
const TICK_MS = 50;
/** Follows the curve and seeks. Short enough to track bursts the curve cuts ahead of. */
const FOLLOW_TAU_SEC = 0.25;
/** A profile that lands mid-play (first play of a file) fades in instead of jumping. */
const ARRIVAL_TAU_SEC = 1.2;

const profiles = new Map<string, Promise<LoudnessProfile | null>>();

function loadProfile(path: string): Promise<LoudnessProfile | null> {
  const key = path.toLowerCase();
  const hit = profiles.get(key);
  if (hit) return hit;
  const p = invoke<LoudnessProfile | null>("get_loudness_profile", { path }).catch(() => null);
  profiles.set(key, p);
  if (profiles.size > PROFILE_MEMO_CAP) profiles.delete(profiles.keys().next().value!);
  // Failures are not memoized so a file ffmpeg could not read yet (still downloading) can retry.
  void p.then((v) => {
    if (!v) profiles.delete(key);
  });
  return p;
}

/** Local files play from `http://asset.localhost/<encoded path>`; anything else is a stream. */
function localPathFromSrc(src: string): string | null {
  try {
    const u = new URL(src);
    return u.hostname === "asset.localhost" ? decodeURIComponent(u.pathname.slice(1)) : null;
  } catch {
    return null;
  }
}

const readMode = (): VolumeLevelingMode => useRuforgeStore.getState().settings.volumeLeveling ?? "dynamic";

/**
 * Drives the leveling gain of whatever element `getEl` returns, from that file's loudness
 * profile, until the returned cleanup runs. The getter is read every tick, so element swaps
 * (audio and video share one ref in the mini player) need no wiring.
 */
export function attachVolumeLeveler(getEl: () => HTMLMediaElement | null): () => void {
  let el: HTMLMediaElement | null = null;
  let src = "";
  let curve: LevelingCurve | null = null;
  let profile: LoudnessProfile | null = null;
  let mode = readMode();
  let applied = 1;
  let tau = FOLLOW_TAU_SEC;
  let lastTick = performance.now();
  let request = 0;

  const rebuild = () => {
    curve = profile && mode !== "off" ? buildLevelingCurve(profile, mode === "dynamic") : null;
  };

  const load = (media: HTMLMediaElement) => {
    src = media.currentSrc;
    profile = null;
    curve = null;
    // New file: the old file's gain means nothing for it, and no audio has played yet.
    applied = 1;
    setMediaLevelGain(media, 1);
    const id = ++request;
    const path = localPathFromSrc(src);
    if (!path) return;
    void loadProfile(path).then((p) => {
      if (id !== request || !p) return;
      profile = p;
      rebuild();
      tau = media.paused || media.currentTime < 0.5 ? 0 : ARRIVAL_TAU_SEC;
    });
  };

  const tick = () => {
    const now = performance.now();
    const dt = (now - lastTick) / 1000;
    lastTick = now;
    const next = getEl();
    if (next !== el) {
      if (el) setMediaLevelGain(el, 1);
      el = next;
      src = "";
      request++;
    }
    if (!el) return;
    if (el.currentSrc !== src) load(el);
    const target = curve ? curveGainAt(curve, el.currentTime) : 1;
    if (tau <= 0) {
      applied = target;
      tau = FOLLOW_TAU_SEC;
    } else {
      applied += (target - applied) * (1 - Math.exp(-dt / tau));
      if (Math.abs(target - applied) < 0.002) tau = FOLLOW_TAU_SEC;
    }
    setMediaLevelGain(el, applied);
  };

  tick();
  // A timer, not rAF: music keeps playing with the window hidden, and audible pages are exempt
  // from background timer throttling.
  const timer = window.setInterval(tick, TICK_MS);
  const unsubMode = useRuforgeStore.subscribe((s) => {
    const nextMode = s.settings.volumeLeveling ?? "dynamic";
    if (nextMode === mode) return;
    mode = nextMode;
    rebuild();
  });

  return () => {
    window.clearInterval(timer);
    unsubMode();
    request++;
    if (el) setMediaLevelGain(el, 1);
  };
}

let mainStarted = false;

/** Main window: levels whichever element the playback registry holds (player video or music). */
export function startMainVolumeLeveler(): void {
  if (mainStarted) return;
  mainStarted = true;
  attachVolumeLeveler(getPlaybackMediaElement);
  const syncAuto = (mode: VolumeLevelingMode) =>
    void invoke("loudness_set_auto", { enabled: mode !== "off" }).catch(() => {});
  let mode = readMode();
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
  useEffect(() => attachVolumeLeveler(() => ref.current), [ref]);
}
