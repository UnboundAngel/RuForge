import { useCallback } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { applyMediaOutputState } from "@/applyMediaOutputState";
import type { usePlayerCenterFeedback } from "@/components/player/usePlayerCenterFeedback";
import type { MiniPlaybackCore } from "./useMiniPlaybackCore";

export function useMiniVolume(
  core: MiniPlaybackCore,
  showCenterFeedback: ReturnType<typeof usePlayerCenterFeedback>["showFeedback"],
) {
  const { volumeLabel, setVolumeLabel, isMuted, setIsMuted, mediaRef, endFadeGainRef } = core;

  const adjustVolume = (delta: number) => {
    const start = volumeLabel / 100;
    const target = Math.max(0, Math.min(1, start + delta));
    if (Math.abs(target - start) < 0.001) return;

    setVolumeLabel(Math.round(target * 100));
    localStorage.setItem("miniplayer-volume", target.toString());
    if (mediaRef.current) {
      applyMediaOutputState(
        mediaRef.current,
        target * endFadeGainRef.current,
        isMuted,
      );
    }
    showCenterFeedback({
      kind: "volume",
      level: target,
      muted: target <= 0,
    });
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (!mediaRef.current || e.ctrlKey) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (e.deltaY === 0) return;

    // Request window focus on interaction. The onFocusChanged listener will handle the opacity.
    void getCurrentWindow().setFocus();

    // Unmute on scroll if muted
    if (mediaRef.current.muted) {
      mediaRef.current.muted = false;
      setIsMuted(false);
    }

    const delta = e.deltaY > 0 ? -0.05 : 0.05;
    adjustVolume(delta);
  };

  const changeVolume = useCallback(
    (v: number) => {
      const clamped = Math.min(1, Math.max(0, v));
      const pct = Math.round(clamped * 100);
      const nextMuted = clamped > 0 ? false : isMuted;
      setVolumeLabel(pct);
      localStorage.setItem("miniplayer-volume", String(clamped));
      if (clamped > 0 && isMuted) setIsMuted(false);
      const el = mediaRef.current;
      if (el) {
        applyMediaOutputState(el, clamped * endFadeGainRef.current, nextMuted);
      }
      showCenterFeedback({
        kind: "volume",
        level: clamped,
        muted: nextMuted,
      });
    },
    [isMuted, showCenterFeedback, setVolumeLabel, setIsMuted, mediaRef, endFadeGainRef],
  );

  return { handleWheel, changeVolume };
}
