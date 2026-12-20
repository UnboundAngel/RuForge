import { useCallback } from "react";
import { useMotionValue, useTransform } from "motion/react";
import { SIDE_PANEL_WIDTH } from "../player/sidePanel/sidePanelWidth";

export function useSidePanelMotion() {
  const commentsPanelX = useMotionValue(SIDE_PANEL_WIDTH);
  const nextUpPanelX = useMotionValue(SIDE_PANEL_WIDTH);
  const handleNextUpPanelX = useCallback((x: number) => nextUpPanelX.set(x), [nextUpPanelX]);
  /** How much of the right edge a side panel covers; the video and the control bar give that space up. */
  const sidePanelInset = useTransform(() =>
    Math.max(SIDE_PANEL_WIDTH - commentsPanelX.get(), SIDE_PANEL_WIDTH - nextUpPanelX.get(), 0),
  );
  const commentsVideoScale = useTransform(
    sidePanelInset,
    [0, SIDE_PANEL_WIDTH],
    [1, 0.82],
  );
  const commentsVideoTranslateX = useTransform(sidePanelInset, (inset) => -inset / 2);

  const handleCommentsPanelX = useCallback((x: number) => {
    commentsPanelX.set(x);
  }, [commentsPanelX]);

  return { sidePanelInset, commentsVideoScale, commentsVideoTranslateX, handleCommentsPanelX, handleNextUpPanelX };
}
