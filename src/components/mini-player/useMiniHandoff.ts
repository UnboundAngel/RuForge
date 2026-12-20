import { useCallback, useLayoutEffect } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { closeVideoMiniFromMini } from "@/lib/mainPlaybackClaim";
import { registerVideoMiniHandoffSink } from "@/lib/videoMiniHandoffBridge";
import { applyMediaOutputState } from "@/applyMediaOutputState";
import { writePlaybackPos } from "@/playbackStorage";
import {
  readLoopModeForPath,
  resolveLoopModeForPlay,
} from "@/playbackLoopStorage";
import { readInitialPlayerLoopModeFromLs, writePlayerLoopModeToLs } from "@/store/types";
import type { PlayInMiniPayload, SendToMainPayload } from "@/playerHandoff";
import { incrementViewCount } from "./incrementViewCount";
import type { MiniPlaybackCore } from "./useMiniPlaybackCore";

export function useMiniHandoff(
  core: MiniPlaybackCore,
  setMiniNavMode: (mode: string) => void,
) {
  const {
    playingFile,
    setPlayingFile,
    setIsPaused,
    setIsMuted,
    setVolumeLabel,
    setCurrentTime,
    setDuration,
    setProgress,
    setBuffered,
    setLoopMode,
    setPlaybackSpeed,
    mediaRef,
    mediaPathRef,
    playInMiniStartTimeRef,
    handoffPausedRef,
    resumeSeekAppliedPathRef,
    endFadeGainRef,
    playbackSpeed,
    volumeLabel,
    isMuted,
  } = core;

  const applyMiniHandoff = (payload: PlayInMiniPayload) => {
    const startTime = Number.isFinite(payload.startTime) ? Math.max(0, payload.startTime) : 0;
    const paused = payload.paused ?? false;
    handoffPausedRef.current = paused;
    playInMiniStartTimeRef.current = startTime;

    if (typeof payload.playbackSpeed === "number" && payload.playbackSpeed > 0) {
      setPlaybackSpeed(payload.playbackSpeed);
    }
    if (typeof payload.volume === "number") {
      const vol = Math.max(0, Math.min(1, payload.volume));
      setVolumeLabel(Math.round(vol * 100));
      localStorage.setItem("miniplayer-volume", String(vol));
    }
    if (typeof payload.muted === "boolean") setIsMuted(payload.muted);

    if (mediaPathRef.current !== payload.file.path) {
      setIsPaused(paused);
      return;
    }

    const v = mediaRef.current;
    if (!v) return;
    let t = startTime;
    const durReady = isFinite(v.duration) && v.duration > 0;
    if (durReady) t = Math.min(t, v.duration);
    v.currentTime = t;
    v.playbackRate = payload.playbackSpeed ?? playbackSpeed;
    applyMediaOutputState(
      v,
      (typeof payload.volume === "number" ? payload.volume : volumeLabel / 100) *
        endFadeGainRef.current,
      payload.muted ?? isMuted,
    );
    if (paused) {
      v.pause();
      setIsPaused(true);
    } else {
      void v.play().catch(() => {});
      setIsPaused(false);
    }
    if (durReady) {
      playInMiniStartTimeRef.current = null;
      resumeSeekAppliedPathRef.current = payload.file.path;
      setCurrentTime(t);
      setDuration(v.duration);
      setProgress((t / v.duration) * 100);
    }
  };

  const applyPlayInMiniHandoff = useCallback((payload: PlayInMiniPayload) => {
    const startTime = Number.isFinite(payload.startTime)
      ? Math.max(0, payload.startTime)
      : 0;
    playInMiniStartTimeRef.current = startTime;
    handoffPausedRef.current = payload.paused ?? false;
    setCurrentTime(startTime);
    setDuration(0);
    setProgress(0);
    setBuffered(0);
    setPlayingFile(payload.file);
    if (payload.navMode) setMiniNavMode(payload.navMode);
    const session = readInitialPlayerLoopModeFromLs();
    const nextLoop = resolveLoopModeForPlay(readLoopModeForPath(payload.file.path), session);
    if (nextLoop !== session) writePlayerLoopModeToLs(nextLoop);
    setLoopMode(nextLoop);
    incrementViewCount(payload.file);
    void emit("stop-playback", "mini-player");
    getCurrentWindow().setFocus().catch(console.error);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => applyMiniHandoff(payload));
    });
  }, [
    handoffPausedRef,
    playInMiniStartTimeRef,
    setBuffered,
    setCurrentTime,
    setDuration,
    setLoopMode,
    setMiniNavMode,
    setPlayingFile,
    setProgress,
  ]);

  useLayoutEffect(() => registerVideoMiniHandoffSink(applyPlayInMiniHandoff), [
    applyPlayInMiniHandoff,
  ]);

  useLayoutEffect(() => {
    let disposed = false;
    const cleanups: Array<() => void> = [];

    void listen<string>("stop-playback", (event) => {
      if (event.payload !== "mini-player") {
        const v = mediaRef.current;
        if (v) v.pause();
        setPlayingFile(null);
        setIsPaused(true);
      }
    }).then((fn) => {
      if (disposed) {
        fn();
        return;
      }
      cleanups.push(fn);
    });

    return () => {
      disposed = true;
      for (const fn of cleanups) fn();
    };
    // applyMiniHandoff closes over latest volume/speed handlers
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sendBackToMain = async () => {
    if (!playingFile) return;
    const media = mediaRef.current;
    const payload: SendToMainPayload = {
      file: playingFile,
      currentTime: media?.currentTime ?? 0,
      paused: media ? media.paused : true,
      playbackSpeed,
      volume: volumeLabel / 100,
      muted: isMuted,
    };
    if (media) {
      writePlaybackPos(playingFile.path, media.currentTime, media.duration);
    }
    await emit("send-to-main", payload);
    const main = await WebviewWindow.getByLabel("main");
    await main?.setFocus().catch(console.error);
    await closeVideoMiniFromMini();
  };

  return { sendBackToMain };
}
