import { useCallback, useEffect, useState, type RefObject } from "react";

import type { useDevCaptureChrome } from "@/components/dev-captures/devCaptureChromeContext";
import { ISLAND_CAPTURE_AUTO_DISMISS_MS } from "@/lib/devCaptureDismiss";
import { crashPreviewCaptureContextLabel } from "@/lib/devCaptureScreenLabel";
import type { useCrashRecoveryPreview } from "@/lib/crashRecoveryPreview";
import type { DevCaptureEntry } from "@/lib/devCapturesTypes";

type IslandSavedCapture = {
  entry: DevCaptureEntry;
  previewSrc: string;
  contextLabel: string;
};

/** Dev-capture flow on the island: hover state, the saved-capture card and its auto dismiss. */
export function useIslandSavedCapture(
  islandWrapRef: RefObject<HTMLDivElement | null>,
  devCaptureChrome: ReturnType<typeof useDevCaptureChrome>,
  crashRecoveryPreview: ReturnType<typeof useCrashRecoveryPreview>,
) {
  const [captureHover, setCaptureHover] = useState(false);
  const [savedCaptureHover, setSavedCaptureHover] = useState(false);
  const [savedCapture, setSavedCapture] = useState<IslandSavedCapture | null>(null);

  const dismissSavedCapture = useCallback(() => {
    setSavedCapture((prev) => {
      if (prev) URL.revokeObjectURL(prev.previewSrc);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!crashRecoveryPreview) {
      dismissSavedCapture();
      setCaptureHover(false);
      setSavedCaptureHover(false);
    }
  }, [crashRecoveryPreview, dismissSavedCapture]);

  useEffect(() => {
    if (!savedCapture || savedCaptureHover) return;
    const timer = window.setTimeout(dismissSavedCapture, ISLAND_CAPTURE_AUTO_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [savedCapture, savedCaptureHover, dismissSavedCapture]);

  useEffect(() => {
    return () => {
      setSavedCapture((prev) => {
        if (prev) URL.revokeObjectURL(prev.previewSrc);
        return null;
      });
    };
  }, []);

  const handleIslandCapture = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      const el = islandWrapRef.current;
      if (!el || devCaptureChrome.capturing || !crashRecoveryPreview) return;
      const contextLabel = crashPreviewCaptureContextLabel(crashRecoveryPreview);
      void devCaptureChrome
        .captureFromTrigger(el.getBoundingClientRect(), contextLabel, "island")
        .then((result) => {
          if (!result || !("previewSrc" in result)) return;
          setSavedCapture((prev) => {
            if (prev) URL.revokeObjectURL(prev.previewSrc);
            return {
              entry: result.entry,
              previewSrc: result.previewSrc,
              contextLabel: result.contextLabel,
            };
          });
        });
    },
    [devCaptureChrome, crashRecoveryPreview, islandWrapRef],
  );

  return {
    savedCapture,
    captureHover,
    setCaptureHover,
    setSavedCaptureHover,
    dismissSavedCapture,
    handleIslandCapture,
  };
}
