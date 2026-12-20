import { useCallback, useEffect, useRef, useState } from "react";

export function useControlsAutoHide(
  isPaused: boolean,
  holds: { isScrubbing: boolean; isVolumeDragging: boolean; showPlayerMoreMenu: boolean; showChapterMap: boolean },
) {
  const { isScrubbing, isVolumeDragging, showPlayerMoreMenu, showChapterMap } = holds;
  const [showControls, setShowControls] = useState(true);
  const controlsTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (controlsTimeout.current) clearTimeout(controlsTimeout.current);
    },
    [],
  );

  const resetControlsTimer = useCallback(() => {
    setShowControls(true);
    if (controlsTimeout.current) clearTimeout(controlsTimeout.current);
    // An open menu keeps the bar up, or it would hide the menu while you read it.
    if (!isPaused && !isScrubbing && !isVolumeDragging && !showPlayerMoreMenu && !showChapterMap) {
      controlsTimeout.current = setTimeout(() => setShowControls(false), 3000);
    }
  }, [isPaused, isScrubbing, isVolumeDragging, showPlayerMoreMenu, showChapterMap]);

  useEffect(() => {
    resetControlsTimer();
  }, [isPaused, resetControlsTimer]);

  return { showControls, setShowControls, resetControlsTimer };
}
