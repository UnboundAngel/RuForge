import { useState, useRef, useCallback } from "react";
import { useVideoDescription } from "@/hooks/useVideoDescription";

export function useMiniDescription(path: string | undefined) {
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const [controlsStackHeight, setControlsStackHeight] = useState(0);
  const controlsStackRoRef = useRef<ResizeObserver | null>(null);
  const attachControlsStack = useCallback((el: HTMLDivElement | null) => {
    controlsStackRoRef.current?.disconnect();
    controlsStackRoRef.current = null;
    if (!el) return;
    const measure = () => setControlsStackHeight(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    controlsStackRoRef.current = ro;
  }, []);
  const { text: descriptionText, loading: descriptionLoading, viewCount: descriptionViews, uploadDate: descriptionDate } = useVideoDescription(path);

  return {
    descriptionOpen,
    setDescriptionOpen,
    controlsStackHeight,
    attachControlsStack,
    descriptionText,
    descriptionLoading,
    descriptionViews,
    descriptionDate,
  };
}
