import { invoke } from "@tauri-apps/api/core";
import { lruSet } from "@/lib/lruMap";
import { mediaPathKey } from "@/lib/mediaPathMatch";
import { localPathFromMediaUrl } from "@/lib/mediaSrc";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { VolumeLevelingMode } from "@/store/types";
import { buildLevelingCurve, curveGainAt, type LevelingCurve, type LoudnessProfile } from "./levelingCurve";

const MEMO_CAP = 64;

/**
 * Used for a local file whose profile has not come back yet, once the start hold runs out
 * (first play of a file ffmpeg is still measuring). Most masters sit well above the -18 target,
 * so starting under them and rising is far less jarring than starting loud and dropping.
 */
export const UNMEASURED_GAIN = 10 ** (-6 / 20);

/** `undefined`: the file could not be measured right now (locked, ffmpeg missing); ask again later. */
type Lookup = LoudnessProfile | null | undefined;

const inflight = new Map<string, { p: Promise<Lookup>; prefetch: boolean }>();
/** Lookups that came back, readable synchronously so a skip can level its first sample. */
const settled = new Map<string, LoudnessProfile | null>();
const curves = new WeakMap<LoudnessProfile, { dynamic: boolean; curve: LevelingCurve }>();

export const readLevelingMode = (): VolumeLevelingMode =>
  useRuforgeStore.getState().settings.volumeLeveling ?? "dynamic";

/**
 * `prefetch` looks ahead without claiming Rust's decode slot. A play does not join a prefetch in
 * flight: the play would supersede it in Rust and get nothing back.
 */
export function loadLoudnessProfile(path: string, prefetch = false): Promise<Lookup> {
  const key = mediaPathKey(path);
  const hit = inflight.get(key);
  if (hit && (prefetch || !hit.prefetch)) return hit.p;
  const p = invoke<LoudnessProfile | null>("get_loudness_profile", { path, prefetch }).catch(() => undefined);
  const entry = { p, prefetch };
  inflight.set(key, entry);
  void p.then((v) => {
    if (inflight.get(key) === entry) inflight.delete(key);
    // A failure stays unsettled so the file keeps the unmeasured gain and the next play retries.
    // A miss (no audio) is remembered so a replay does not hold again, but the next lookup still
    // asks Rust: a file that was still downloading may be measurable now.
    if (v !== undefined) lruSet(settled, key, v, MEMO_CAP);
  });
  return p;
}

/** A file replaced at the same path must not keep the old file's curve. */
export function forgetLoudnessProfiles(paths: readonly string[]): void {
  for (const path of paths) settled.delete(mediaPathKey(path));
}

/** Warms the sync cache for a track that is likely to play next. */
export function prefetchLoudnessProfile(path: string | null | undefined): void {
  if (!path || readLevelingMode() === "off") return;
  if (settled.get(mediaPathKey(path))) return;
  void loadLoudnessProfile(path, true);
}

/** `undefined` while no lookup for `path` has come back yet; `null` when one came back empty. */
export function peekLoudnessProfile(path: string): Lookup {
  return settled.get(mediaPathKey(path));
}

export function levelingCurveFor(profile: LoudnessProfile | null, mode: VolumeLevelingMode): LevelingCurve | null {
  if (!profile || mode === "off") return null;
  const dynamic = mode === "dynamic";
  const hit = curves.get(profile);
  if (hit && hit.dynamic === dynamic) return hit.curve;
  const curve = buildLevelingCurve(profile, dynamic);
  curves.set(profile, { dynamic, curve });
  return curve;
}

/** Leveling gain for a local file at `timeSec` from what is cached now, never waiting. */
export function levelingGainNow(path: string, timeSec: number): number {
  const mode = readLevelingMode();
  if (mode === "off") return 1;
  const profile = peekLoudnessProfile(path);
  if (profile === undefined) return UNMEASURED_GAIN;
  const curve = levelingCurveFor(profile, mode);
  return curve ? curveGainAt(curve, timeSec) : 1;
}

/** Local files play from `http://asset.localhost/<encoded path>` (the loopback server on Linux); anything else is a stream. */
export function localPathFromSrc(src: string): string | null {
  try {
    return localPathFromMediaUrl(new URL(src));
  } catch {
    return null;
  }
}
