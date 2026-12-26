import { useEffect, useMemo, useRef, useState } from "react";
import { mediaOutputGain } from "@/applyMediaOutputState";
import { applyAudioOutputSink } from "@/audioOutputDevices";
import { mediaSrc } from "@/lib/mediaSrc";
import { disposeStyledOutput } from "@/playback/equalizer/styledOutput";
import { invokeScheduled } from "@/lib/scheduled/status";
import { loadLoudnessProfile, peekLoudnessProfile } from "@/playback/loudness/loudnessProfiles";
import { attachVolumeLeveler } from "@/playback/loudness/volumeLeveler";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { pickCovers } from "./prints/pickCovers";
import type { Recap } from "./recapLoader";
import { loudestStart, recapSong, tooLong } from "./soundtrackPick";

/** A shipped instrumental for a library with no usable song: `new URL("./<file>", import.meta.url).href`. */
const FALLBACK_TRACK: string | null = null;
const FADE_MS = 600;
const POLL_MS = 500;
/** Longest a song is held back for its profile: enough for a cached one, not for measuring. */
const PROFILE_WAIT_MS = 300;

async function startOf(path: string) {
  const profile =
    peekLoudnessProfile(path) ??
    (await Promise.race([
      loadLoudnessProfile(path, true),
      new Promise<undefined>((resolve) => setTimeout(resolve, PROFILE_WAIT_MS)),
    ]));
  return profile ? loudestStart(profile.shortTerm, profile.step) : null;
}

/** How far each element is faded in, 0 to 1. */
const faded = new WeakMap<HTMLAudioElement, number>();

/** The player's volume and leveling, scaled by the fade. The root undoes the slider's squared taper. */
function output(el: HTMLAudioElement) {
  el.volume = mediaOutputGain(el, useRuforgeStore.getState().volume * Math.sqrt(faded.get(el) ?? 0));
}

/** Linear, so two opposite ramps keep the summed volume level. */
function fade(el: HTMLAudioElement, to: number, done?: () => void) {
  const from = faded.get(el) ?? 0;
  const start = performance.now();
  const timer = setInterval(() => {
    const t = Math.min(1, (performance.now() - start) / FADE_MS);
    faded.set(el, from + (to - from) * t);
    output(el);
    if (t < 1) return;
    clearInterval(timer);
    done?.();
  }, 30);
  return () => clearInterval(timer);
}

function release(el: HTMLAudioElement) {
  el.pause();
  disposeStyledOutput(el);
  el.removeAttribute("src");
  el.load();
}

/** True until a player or Explorer page is heard, then false for the rest of this showing. */
function useQuietApp() {
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      const audible = await invokeScheduled<boolean>("recap-finale", "audible").catch(() => true);
      if (!live) return;
      setQuiet(!audible);
      if (!audible) timer = setTimeout(check, POLL_MS);
    };
    void check();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, []);
  return quiet;
}

/** One of the viewer's own songs under the slides. Returns the mute control, or nothing when there is nothing to play. */
export function useSoundtrack(recap: Recap | null, open: boolean) {
  const picks = useMemo(
    () => (recap ? pickCovers(recap.data, useRuforgeStore.getState().entries) : null),
    [recap],
  );
  const [bad, setBad] = useState<ReadonlySet<string>>(() => new Set<string>());
  const quiet = useQuietApp();
  const muted = useRuforgeStore((s) => s.isMuted);
  const volume = useRuforgeStore((s) => s.volume);
  const players = useRef(new Set<HTMLAudioElement>());

  const path = picks ? recapSong(picks, bad)?.path : undefined;
  const track = path ? mediaSrc(path) : recap ? FALLBACK_TRACK : null;
  const src = open && quiet ? track : null;

  useEffect(() => {
    for (const el of players.current) {
      el.muted = muted;
      output(el);
    }
  }, [muted, volume]);

  useEffect(() => {
    if (!src) return;
    const el = new Audio();
    const all = players.current;
    all.add(el);
    el.loop = true;
    el.crossOrigin = "anonymous";
    output(el);
    el.muted = useRuforgeStore.getState().isMuted;
    const stopLeveling = attachVolumeLeveler(() => el);
    let stopFade: (() => void) | undefined;
    let ready = false;
    let gone = false;
    const drop = () => path && setBad((prev) => new Set(prev).add(path));
    const play = async () => {
      await applyAudioOutputSink(el);
      if (gone || !ready || document.hidden) return;
      // A file that cannot play also fires `error`, which moves on to the next song.
      await el.play().catch(() => {});
    };
    const onVisibility = () => (document.hidden ? el.pause() : void play());
    el.onerror = drop;
    el.onloadedmetadata = async () => {
      if (tooLong(el.duration)) return drop();
      const loudest = path ? await startOf(path) : null;
      if (gone) return;
      if (Number.isFinite(el.duration)) el.currentTime = loudest ?? el.duration / 3;
      ready = true;
      stopFade = fade(el, 1);
      void play();
    };
    el.src = src;
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      gone = true;
      stopFade?.();
      document.removeEventListener("visibilitychange", onVisibility);
      el.onerror = null;
      el.onloadedmetadata = null;
      const end = () => {
        stopLeveling();
        all.delete(el);
        release(el);
      };
      if (el.paused || document.hidden) end();
      else fade(el, 0, end);
    };
  }, [src, path]);

  if (!quiet || !track) return undefined;
  const toggle = () => useRuforgeStore.getState().setMuted(!muted);
  return { muted, toggle };
}
