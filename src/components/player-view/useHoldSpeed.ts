import { useEffect, useRef, useState, type RefObject } from "react";
import type { PlayerCore } from "./types";

export function useHoldSpeed(
  { audioDelegated, hostAudio }: PlayerCore,
  containerRef: RefObject<HTMLDivElement | null>,
  playbackSpeed: number,
  setPlaybackSpeed: (speed: number) => void,
) {
  const [isPressing, setIsPressing] = useState<"left" | "right" | null>(null);
  const [previousSpeed, setPreviousSpeed] = useState(1);
  const pressTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blockClickRef = useRef(false);
  useEffect(
    () => () => {
      // The press timer drives the shared host audio's speed, so it must not fire after the player closes.
      if (pressTimeout.current) clearTimeout(pressTimeout.current);
    },
    [],
  );

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return; // Only left click
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = e.clientX - rect.left;
    const side = x > rect.width / 2 ? "right" : "left";

    pressTimeout.current = setTimeout(() => {
      setIsPressing(side);
      setPreviousSpeed(playbackSpeed);
      const nextSpeed = side === "right" ? 2 : 0.5;
      if (audioDelegated && hostAudio) {
        hostAudio.setPlaybackSpeed(nextSpeed);
      }
      setPlaybackSpeed(nextSpeed);
    }, 500);
  };

  const handleMouseUp = () => {
    if (pressTimeout.current) {
      clearTimeout(pressTimeout.current);
      pressTimeout.current = null;
    }
    if (isPressing) {
      setPlaybackSpeed(previousSpeed);
      setIsPressing(null);
      blockClickRef.current = true;
      // Safety reset in case click event doesn't fire for some reason
      setTimeout(() => { blockClickRef.current = false; }, 50);
    }
  };

  return { isPressing, blockClickRef, handleMouseDown, handleMouseUp };
}
