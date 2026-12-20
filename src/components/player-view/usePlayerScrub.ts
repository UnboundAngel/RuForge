import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { Chapter } from "../../types";
import { timeForScrubberClientX } from "../../chapters";
import { writePlaybackPos } from "../../playbackStorage";
import { peekAnalyserGraph } from "@/audioAnalyserGraph";
import type { PlayerCore } from "./types";

const SCRUB_DUCK_OUT_SEC = 0.008;
const SCRUB_DUCK_IN_SEC = 0.012;

export function usePlayerScrub(
  core: PlayerCore,
  scrubberRef: RefObject<HTMLDivElement | null>,
  chapters: Chapter[] | null,
) {
  const {
    file,
    audioDelegated,
    hostAudio,
    mediaRef,
    durationRef,
    duration,
    setProgress,
    setCurrentTime,
    setBuffered,
    syncVideoBridgeTelemetry,
  } = core;
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubDragPercent, setScrubDragPercent] = useState<number | null>(null);
  const scrubGenerationRef = useRef(0);
  /** Blocks `timeupdate` from snapping the scrub thumb while a seek is in flight. */
  const isUserSeekingRef = useRef(false);
  const lastPlaybackPersistRef = useRef(0);

  // A seek still in flight when the file swaps never fires `seeked`, which would leave the flag stuck and skip the next file's resume.
  useEffect(() => {
    isUserSeekingRef.current = false;
    scrubGenerationRef.current += 1;
  }, [file.path]);

  const syncProgressFromVideo = useCallback((vid: HTMLMediaElement) => {
    if (!isFinite(vid.duration) || vid.duration <= 0) return;
    setCurrentTime(vid.currentTime);
    setProgress((vid.currentTime / vid.duration) * 100);
    if (vid.buffered.length > 0) {
      setBuffered((vid.buffered.end(vid.buffered.length - 1) / vid.duration) * 100);
    }
  }, [setBuffered, setCurrentTime, setProgress]);

  const applyScrubTime = useCallback(
    (t: number, opts?: { persist?: boolean }) => {
      const delegatedDur =
        audioDelegated && hostAudio && hostAudio.duration > 0 ? hostAudio.duration : 0;
      const vid = mediaRef.current;
      const dur =
        delegatedDur > 0
          ? delegatedDur
          : vid && isFinite(vid.duration) && vid.duration > 0
            ? vid.duration
            : 0;
      if (dur <= 0) return;
      const clamped = Math.min(dur, Math.max(0, t));
      const ratio = clamped / dur;
      isUserSeekingRef.current = true;
      setScrubDragPercent(ratio * 100);
      setCurrentTime(clamped);
      setProgress(ratio * 100);
      if (audioDelegated && hostAudio) {
        hostAudio.seek(clamped);
      } else if (vid) {
        vid.currentTime = clamped;
      }
      if (opts?.persist) {
        writePlaybackPos(file.path, clamped, dur);
        lastPlaybackPersistRef.current = Date.now();
      }
      syncVideoBridgeTelemetry();
    },
    [file.path, audioDelegated, hostAudio, mediaRef, setCurrentTime, setProgress],
  );

  const applyScrubPosition = useCallback(
    (pos: number, opts?: { persist?: boolean }) => {
      const delegatedDur =
        audioDelegated && hostAudio && hostAudio.duration > 0 ? hostAudio.duration : 0;
      const vid = mediaRef.current;
      const dur =
        delegatedDur > 0
          ? delegatedDur
          : vid && isFinite(vid.duration) && vid.duration > 0
            ? vid.duration
            : 0;
      if (dur <= 0) return;
      applyScrubTime(pos * dur, opts);
    },
    [applyScrubTime, audioDelegated, hostAudio, mediaRef],
  );

  const seekToTimeSeconds = useCallback(
    (t: number) => {
      const delegatedDur =
        audioDelegated && hostAudio && hostAudio.duration > 0 ? hostAudio.duration : 0;
      const vid = mediaRef.current;
      const dur =
        delegatedDur > 0
          ? delegatedDur
          : vid && isFinite(vid.duration) && vid.duration > 0
            ? vid.duration
            : 0;
      if (dur <= 0) return;
      applyScrubPosition(Math.min(1, Math.max(0, t / dur)), { persist: true });
    },
    [applyScrubPosition, audioDelegated, hostAudio, mediaRef],
  );

  const handleSeeked = useCallback(() => {
    isUserSeekingRef.current = false;
    setScrubDragPercent(null);
    setIsScrubbing(false);
    const vid = mediaRef.current;
    if (vid) syncProgressFromVideo(vid);
    syncVideoBridgeTelemetry();
  }, [syncProgressFromVideo, mediaRef]);

  const beginScrubBridge = useCallback(() => {
    if (audioDelegated && hostAudio) {
      hostAudio.beginScrub();
      return;
    }
    setIsScrubbing(true);
    isUserSeekingRef.current = true;
  }, [audioDelegated, hostAudio]);

  const releaseScrubBridgeVideo = useCallback(
    (seconds: number, dur: number) => {
      const vid = mediaRef.current;
      if (!vid || dur <= 0) return;
      const clamped = Math.max(0, Math.min(dur, seconds));
      const capturedGen = scrubGenerationRef.current;

      const rampGainBackIn = () => {
        if (scrubGenerationRef.current !== capturedGen) return;
        const graph = peekAnalyserGraph(vid);
        if (!graph) return;
        const { gain, ctx } = graph;
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(1, ctx.currentTime + SCRUB_DUCK_IN_SEC);
      };

      const performSeek = () => {
        if (scrubGenerationRef.current !== capturedGen) return;
        vid.currentTime = clamped;
        setCurrentTime(clamped);
        setProgress((clamped / dur) * 100);
        syncVideoBridgeTelemetry();

        const onSeeked = () => {
          vid.removeEventListener("seeked", onSeeked);
          if (scrubGenerationRef.current !== capturedGen) return;
          rampGainBackIn();
        };

        if (vid.seeking) {
          vid.addEventListener("seeked", onSeeked);
          return;
        }

        requestAnimationFrame(() => {
          if (scrubGenerationRef.current !== capturedGen) return;
          if (vid.seeking) {
            vid.addEventListener("seeked", onSeeked);
          } else {
            rampGainBackIn();
          }
        });
      };

      const graph = peekAnalyserGraph(vid);
      if (graph) {
        const { gain, ctx } = graph;
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + SCRUB_DUCK_OUT_SEC);
        window.setTimeout(performSeek, SCRUB_DUCK_OUT_SEC * 1000);
      } else {
        performSeek();
      }
    },
    [mediaRef, setCurrentTime, setProgress],
  );

  const releaseScrubBridge =useCallback(
    (seconds: number) => {
      if (audioDelegated && hostAudio) {
        hostAudio.releaseScrub(seconds);
        return;
      }
      const vid = mediaRef.current;
      const dur =
        vid && isFinite(vid.duration) && vid.duration > 0
          ? vid.duration
          : durationRef.current;
      if (dur <= 0) return;
      releaseScrubBridgeVideo(seconds, dur);
    },
    [audioDelegated, hostAudio, releaseScrubBridgeVideo, durationRef, mediaRef],
  );

  const previewScrubTime = useCallback(
    (t: number) => {
      const delegatedDur =
        audioDelegated && hostAudio && hostAudio.duration > 0 ? hostAudio.duration : 0;
      const vid = mediaRef.current;
      const dur =
        delegatedDur > 0
          ? delegatedDur
          : vid && isFinite(vid.duration) && vid.duration > 0
            ? vid.duration
            : duration > 0
              ? duration
              : 0;
      if (dur <= 0) return;
      const clamped = Math.min(dur, Math.max(0, t));
      const ratio = clamped / dur;
      isUserSeekingRef.current = true;
      setScrubDragPercent(ratio * 100);
      setCurrentTime(clamped);
      setProgress(ratio * 100);
    },
    [duration, audioDelegated, hostAudio, mediaRef, setCurrentTime, setProgress],
  );

  const releaseScrubAtTime = useCallback(
    (t: number) => {
      const delegatedDur =
        audioDelegated && hostAudio && hostAudio.duration > 0 ? hostAudio.duration : 0;
      const vid = mediaRef.current;
      const dur =
        delegatedDur > 0
          ? delegatedDur
          : vid && isFinite(vid.duration) && vid.duration > 0
            ? vid.duration
            : duration > 0
              ? duration
              : 0;
      if (dur <= 0) return;
      const clamped = Math.min(dur, Math.max(0, t));
      writePlaybackPos(file.path, clamped, dur);
      lastPlaybackPersistRef.current = Date.now();
      releaseScrubBridge(clamped);
      syncVideoBridgeTelemetry();
    },
    [file.path, duration, audioDelegated, hostAudio, releaseScrubBridge, mediaRef],
  );

  const resolveScrubTime = useCallback(
    (e: { clientX: number }): number => {
      const rect = scrubberRef.current?.getBoundingClientRect();
      const delegatedDur =
        audioDelegated && hostAudio && hostAudio.duration > 0 ? hostAudio.duration : 0;
      const vid = mediaRef.current;
      const vidDur = vid && isFinite(vid.duration) ? vid.duration : 0;
      if (!rect || rect.width <= 0) return 0;
      const dur = delegatedDur > 0 ? delegatedDur : duration > 0 ? duration : vidDur;
      if (!isFinite(dur) || dur <= 0) return 0;
      return timeForScrubberClientX(
        chapters,
        dur,
        e.clientX,
        rect.left,
        rect.width,
      );
    },
    [chapters, duration, audioDelegated, hostAudio, scrubberRef, mediaRef],
  );

  const handleScrubMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const delegatedDur =
      audioDelegated && hostAudio && hostAudio.duration > 0 ? hostAudio.duration : 0;
    const vid = mediaRef.current;
    const hasDur =
      delegatedDur > 0 || (vid && isFinite(vid.duration) && vid.duration > 0);
    if (!hasDur) return;

    beginScrubBridge();
    previewScrubTime(resolveScrubTime(e));

    const onMove = (ev: MouseEvent) => {
      previewScrubTime(resolveScrubTime(ev));
    };

    const onUp = (ev: MouseEvent) => {
      releaseScrubAtTime(resolveScrubTime(ev));
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  return {
    isScrubbing,
    scrubDragPercent,
    scrubGenerationRef,
    isUserSeekingRef,
    lastPlaybackPersistRef,
    applyScrubPosition,
    seekToTimeSeconds,
    handleSeeked,
    beginScrubBridge,
    releaseScrubBridge,
    handleScrubMouseDown,
  };
}
