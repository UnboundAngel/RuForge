import type { Ref } from "react";
import { PlayerView, type PlayerViewHandle } from "@/components/PlayerView";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { MediaFile } from "@/types";

interface BackgroundVideoPlayerProps {
  file: MediaFile;
  visible: boolean;
  chromeHidden: boolean;
  sidebarChromeLeft: string;
  playerViewRef: Ref<PlayerViewHandle>;
}

export function BackgroundVideoPlayer({
  file,
  visible,
  chromeHidden,
  sidebarChromeLeft,
  playerViewRef,
}: BackgroundVideoPlayerProps) {
  const setActiveTab = useRuforgeStore((s) => s.setActiveTab);
  return (
    <div
      className={
        visible
          ? "pointer-events-auto fixed z-[40] bottom-1.5 right-1.5 overflow-hidden bg-[color:var(--rf-well)] rounded-xl transition-[top,left] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
          : "pointer-events-none fixed left-[-9999px] top-0 h-px w-px overflow-hidden opacity-0"
      }
      style={
        visible
          ? chromeHidden
            ? { top: 6, left: 6 }
            : { top: "var(--rf-titlebar-h)", left: sidebarChromeLeft }
          : undefined
      }
      aria-hidden={!visible}
    >
      <PlayerView
        ref={playerViewRef}
        key={`player-${file.path}`}
        onBack={() => setActiveTab(useRuforgeStore.getState().browseTab)}
      />
    </div>
  );
}
