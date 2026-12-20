import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { holdOverlays, restoreOverlays } from "./closeOverlays";
import { overlayFadeTransition, overlaySettleTransition } from "@/lib/overlayMotion";

/** The notes block the shell, the welcome and onboarding only while the dialog is up; folded into its pill they step aside. */
export function useWhatsNewGate(notesPending: boolean) {
  const reduced = useReducedMotion();
  const [folded, setFolded] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const wasPending = useRef(false);
  useEffect(() => {
    if (notesPending !== wasPending.current) (notesPending ? holdOverlays : restoreOverlays)();
    wasPending.current = notesPending;
  }, [notesPending]);
  // Stepping aside waits until the pill has landed and faded in: the island and welcome would otherwise pop in over the shrinking panel and stall its frames.
  const fold = useCallback(
    (next: boolean) => {
      window.clearTimeout(timer.current);
      if (next && !reduced) timer.current = window.setTimeout(() => setFolded(true), (overlaySettleTransition.duration + overlayFadeTransition.duration) * 1000);
      else setFolded(next);
    },
    [reduced],
  );
  return { blocking: notesPending && !folded, setFolded: fold };
}
