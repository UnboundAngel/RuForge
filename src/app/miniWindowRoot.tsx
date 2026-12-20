import type { ReactNode } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { AppTooltipLayer } from "@/components/ui/TooltipLayer";
import { RfScrollbarHost } from "@/components/ui/RfScrollbarHost";
import { AppToastHost } from "@/components/notifications/AppToastHost";
import MiniPlayer from "@/MiniPlayer";
import MusicMiniPlayer from "@/components/music-mini/MusicMiniPlayer";

/** Root for the mini player windows; `undefined` means this is the main window. */
export function miniWindowRoot(miniKind: "video" | "music" | null): ReactNode | undefined {
  if (miniKind === "video") {
    return (
      <>
        <RfScrollbarHost />
        <AppTooltipLayer />
        <MiniPlayer />
        <AppToastHost clearPlayerDock />
      </>
    );
  }
  if (miniKind === "music") return <><RfScrollbarHost /><MusicMiniPlayer /></>;

  try {
    const label = getCurrentWindow().label;
    if (label === "mini" || label === "music-mini") {
      return null;
    }
  } catch {
    /* web bundle / tests */
  }
  return undefined;
}
