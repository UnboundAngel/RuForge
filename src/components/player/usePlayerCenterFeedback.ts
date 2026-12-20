import { useCallback, useEffect, useRef, useState } from "react";
import type { PlayerCenterFeedbackState } from "./PlayerCenterFeedback";

const PLAYER_CENTER_FEEDBACK_MS = 700;

export function usePlayerCenterFeedback() {
  const [feedback, setFeedback] = useState<PlayerCenterFeedbackState | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showFeedback = useCallback((next: PlayerCenterFeedbackState) => {
    setFeedback(next);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setFeedback(null), PLAYER_CENTER_FEEDBACK_MS);
  }, []);

  useEffect(
    () => () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    },
    [],
  );

  return { feedback, showFeedback };
}
