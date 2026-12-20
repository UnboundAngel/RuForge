import { useEffect, useState } from "react";

import { TooltipBubble } from "@/components/ui/TooltipBubble";
import { listenPrivateState } from "@/lib/privateMailbox";
import {
  TOOLTIP_OVERLAY_PAD,
  TOOLTIP_OVERLAY_STATE_EVENT,
  type TooltipOverlayState,
} from "@/lib/tooltipOverlayEvents";

/** House tooltip in a transparent child webview stacked above the YouTube webviews. */
export default function TooltipOverlayApp() {
  const [state, setState] = useState<TooltipOverlayState>(null);

  useEffect(() => {
    document.documentElement.classList.add("ruforge-overlay-root");
    return () => document.documentElement.classList.remove("ruforge-overlay-root");
  }, []);

  useEffect(() => {
    const unlisten = listenPrivateState<TooltipOverlayState>(
      "tooltip-overlay-state",
      TOOLTIP_OVERLAY_STATE_EVENT,
      setState,
    );
    return () => {
      void unlisten.then((off) => off());
    };
  }, []);

  if (!state) return null;
  return (
    <TooltipBubble
      key={state.key}
      text={state.text}
      shortcut={state.shortcut}
      wrap={state.wrap}
      caret={state.caret}
      style={{ top: TOOLTIP_OVERLAY_PAD, left: TOOLTIP_OVERLAY_PAD, width: state.width }}
    />
  );
}
