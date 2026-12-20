import { useState, useEffect, useRef } from "react";

export function useMiniLayout() {
  const [isCursorVisible, setIsCursorVisible] = useState(true);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const handlePointerUp = () => setIsDragging(false);
    const handleBlur = () => setIsDragging(false);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("blur", handleBlur);
    };
  }, []);
  const cursorTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [winSize, setWinSize] = useState({ width: window.innerWidth, height: window.innerHeight });

  useEffect(() => {
    const handleResize = () => {
      setWinSize({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const isCompactMode = winSize.height < 180;
  const isMicroMode = isCompactMode && winSize.height <= 135 && winSize.height > 85;
  const isTinyMode = isCompactMode && winSize.height <= 85;
  const isSmallMode = (winSize.width < 450 || winSize.height < 300) && !isCompactMode;
  const isLargeMode = !isSmallMode && !isCompactMode;
  const isNarrow = winSize.width < 400;
  const isMini = winSize.width < 340;

  // Hover sidebar slots are 24px each; a third slot only fits once the window is tall enough.
  const sidebarShowsBack = isMicroMode && winSize.height >= 100;

  useEffect(() => {
    const handleMouseMove = () => {
      setIsCursorVisible(true);
      if (cursorTimeout.current) clearTimeout(cursorTimeout.current);
      cursorTimeout.current = setTimeout(() => setIsCursorVisible(false), 2000);
    };

    window.addEventListener("mousemove", handleMouseMove);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (cursorTimeout.current) clearTimeout(cursorTimeout.current);
    };
  }, []);

  return {
    winSize,
    isCompactMode,
    isMicroMode,
    isTinyMode,
    isSmallMode,
    isLargeMode,
    isNarrow,
    isMini,
    sidebarShowsBack,
    isCursorVisible,
    isDragging,
    setIsDragging,
  };
}
