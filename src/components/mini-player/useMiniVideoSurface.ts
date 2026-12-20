import { useState, useEffect, useRef } from "react";
import { isAudioOnlyPath } from "@/mediaKind";
import { useFreezeFrameZoom } from "@/hooks/useFreezeFrameZoom";
import { useVideoAmbientBackdrop } from "@/useVideoAmbientBackdrop";
import type { MiniPlaybackCore } from "./useMiniPlaybackCore";

export function useMiniVideoSurface({
  core,
  isLargeMode,
  isSmallMode,
  winSize,
}: {
  core: MiniPlaybackCore;
  isLargeMode: boolean;
  isSmallMode: boolean;
  winSize: { width: number; height: number };
}) {
  const {
    playingFile,
    playingAudioOnly,
    isPaused,
    mediaRef,
    videoSurfaceRef,
    blockClickRef,
    playbackSpeed,
    setPlaybackSpeed,
  } = core;
  const [videoDims, setVideoDims] = useState<{ w: number; h: number } | null>(null);
  const [isPressing, setIsPressing] = useState<"left" | "right" | null>(null);
  const [previousSpeed, setPreviousSpeed] = useState(1);
  const videoPressTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ambientCanvasRef = useRef<HTMLCanvasElement>(null);
  const freezeZoom = useFreezeFrameZoom({
    viewportRef: videoSurfaceRef,
    mediaRef,
    enabled: isLargeMode && !playingAudioOnly && isPaused,
  });
  const [mediaBlendOpacity, setMediaBlendOpacity] = useState(1);
  const prevVideoPathRef = useRef<string | null>(null);

  useVideoAmbientBackdrop(
    mediaRef as React.RefObject<HTMLVideoElement | null>,
    ambientCanvasRef,
    Boolean(playingFile && !playingAudioOnly && !isSmallMode),
  );

  useEffect(() => {
    if (!playingFile || isAudioOnlyPath(playingFile.path)) {
      prevVideoPathRef.current = playingFile?.path ?? null;
      setMediaBlendOpacity(1);
      return;
    }
    const p = playingFile.path;
    if (prevVideoPathRef.current === null) {
      prevVideoPathRef.current = p;
      setMediaBlendOpacity(1);
      return;
    }
    if (prevVideoPathRef.current === p) {
      setMediaBlendOpacity(1);
      return;
    }
    prevVideoPathRef.current = p;
    setMediaBlendOpacity(0);
    const id = window.setTimeout(() => setMediaBlendOpacity(1), 70);
    return () => clearTimeout(id);
  }, [playingFile]);

  const handleMiniVideoMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 || isSmallMode) return;
    const rect = videoSurfaceRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const x = e.clientX - rect.left;
    const side = x > rect.width / 2 ? "right" : "left";
    videoPressTimeoutRef.current = setTimeout(() => {
      setIsPressing(side);
      setPreviousSpeed(playbackSpeed);
      setPlaybackSpeed(side === "right" ? 2 : 0.5);
    }, 500);
  };

  const handleMiniVideoMouseUpLeave = () => {
    if (videoPressTimeoutRef.current) {
      clearTimeout(videoPressTimeoutRef.current);
      videoPressTimeoutRef.current = null;
    }
    if (isPressing) {
      setPlaybackSpeed(previousSpeed);
      setIsPressing(null);
      blockClickRef.current = true;
      window.setTimeout(() => {
        blockClickRef.current = false;
      }, 50);
    }
  };

  // Ghost paints only the video frame, so the badge pins to that frame's corner, not the window's.
  const ghostFrameInset = (() => {
    if (!videoDims || playingAudioOnly) return { top: 0, right: 0 };
    const scale = Math.min(winSize.width / videoDims.w, winSize.height / videoDims.h);
    return {
      top: Math.max(0, (winSize.height - videoDims.h * scale) / 2),
      right: Math.max(0, (winSize.width - videoDims.w * scale) / 2),
    };
  })();

  return {
    freezeZoom,
    ambientCanvasRef,
    isPressing,
    mediaBlendOpacity,
    setVideoDims,
    handleMiniVideoMouseDown,
    handleMiniVideoMouseUpLeave,
    ghostFrameInset,
  };
}
