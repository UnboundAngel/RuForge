import { useRuforgeStore } from "@/store/ruforgeStore";
import { useDesktopIslandOverlay } from "./useDesktopIslandOverlay";
import { useIslandOverlaySupported } from "./useIslandOverlaySupported";

/** Hosts the hook in its own leaf: playback ticks re-render this, not the whole app tree. */
export function DesktopIslandOverlayDriver({ enabled }: { enabled: boolean }) {
  const mode = useRuforgeStore((s) => s.settings.islandMode);
  const supported = useIslandOverlaySupported();
  // Off tears the effect down, which hides the window; it is never created while off.
  useDesktopIslandOverlay(enabled && mode !== "off" && supported, mode === "always");
  return null;
}
