import { useEffect, useRef, useState } from "react";
import { useVideoAmbientBackdrop } from "../../useVideoAmbientBackdrop";
import type { PlayerCore } from "./types";

export function useVideoBackdrop({ file, audioOnly, mediaRef }: PlayerCore) {
  const ambientCanvasRef = useRef<HTMLCanvasElement>(null);
  const [mediaBlendOpacity, setMediaBlendOpacity] = useState(1);
  const prevVideoPathRef = useRef<string | null>(null);

  useEffect(() => {
    if (audioOnly) {
      prevVideoPathRef.current = file.path;
      setMediaBlendOpacity(1);
      return;
    }
    const p = file.path;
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
  }, [file.path, audioOnly]);

  useVideoAmbientBackdrop(
    mediaRef as React.RefObject<HTMLVideoElement | null>,
    ambientCanvasRef,
    !audioOnly,
  );

  return { ambientCanvasRef, mediaBlendOpacity };
}
