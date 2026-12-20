import { Icon } from "@iconify/react";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Pin, ExternalLink, Speaker, Ghost } from "lucide-react";
import { closeVideoMiniFromMini } from "@/lib/mainPlaybackClaim";
import { isWindowsPlatform } from "@/platformPaths";
import type { MediaFile } from "@/types";
import { Tooltip } from "./MiniPrimitives";
import type { useMiniGhost } from "./useMiniGhost";

export function MiniTopStrip({
  playingFile,
  playingAudioOnly,
  isMicroMode,
  isTinyMode,
  isCompactMode,
  isSmallMode,
  ghostMode,
  setGhostMode,
  ghost,
  isMediaSelectorOpen,
  setIsMediaSelectorOpen,
  isPinned,
  setIsPinned,
  sendBackToMain,
}: {
  playingFile: MediaFile | null;
  playingAudioOnly: boolean;
  isMicroMode: boolean;
  isTinyMode: boolean;
  isCompactMode: boolean;
  isSmallMode: boolean;
  ghostMode: boolean;
  setGhostMode: (v: boolean) => void;
  ghost: ReturnType<typeof useMiniGhost>;
  isMediaSelectorOpen: boolean;
  setIsMediaSelectorOpen: (v: boolean) => void;
  isPinned: boolean;
  setIsPinned: (v: boolean) => void;
  sendBackToMain: () => Promise<void>;
}) {
  const { canGhost, canGhostRef, noteManualToggle, ghostToggleLabel } = ghost;
  const isProbablyWindows = isWindowsPlatform();

  const openWindowsSoundSettings = () => {
    invoke("open_windows_sound_settings").catch(console.error);
  };

  return (
    <div className={`absolute top-0 left-0 right-0 h-12 z-[100] flex items-center justify-between px-3 pointer-events-none group-hover/mini:opacity-100 opacity-0 transition-opacity duration-300 ${(isMicroMode || isTinyMode || ghostMode) ? 'hidden' : ''}`}>
      {!isCompactMode && playingFile ? (
        <Tooltip text="Toggle Media Selector" disabled={isSmallMode}>
          <button
            onClick={() => setIsMediaSelectorOpen(!isMediaSelectorOpen)}
            className={`p-1.5 pointer-events-auto transition-colors ${isMediaSelectorOpen ? 'text-[color:var(--accent)]' : 'text-stone-400 hover:text-white'}`}
          >
            <Icon icon="tabler:library" width={18} height={18} />
          </button>
        </Tooltip>
      ) : (
        <div className="w-8" />
      )}

      <div
        className="flex-1 h-full cursor-move pointer-events-auto relative"
        onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            void getCurrentWindow().startDragging();
        }}
      />

      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 grid grid-rows-2 grid-flow-col gap-1 opacity-20 pointer-events-none">
        {[...Array(8)].map((_, i) => <div key={i} className="w-0.5 h-0.5 bg-white rounded-full" />)}
      </div>

      <div className="flex items-center space-x-1 pointer-events-auto">
        {!isCompactMode && playingFile && (
          <Tooltip text="Back to App" disabled={isSmallMode}>
            <button
              type="button"
              onClick={async (e) => {
                e.stopPropagation();
                await sendBackToMain();
              }}
              className="p-1.5 text-stone-400 hover:text-[color:var(--accent)] transition-colors"
            >
              <ExternalLink size={16} strokeWidth={2.5} />
            </button>
          </Tooltip>
        )}
        {!isCompactMode && playingFile && playingAudioOnly && isProbablyWindows && (
          <Tooltip text="Windows Sound Settings" disabled={isSmallMode}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openWindowsSoundSettings();
              }}
              className="p-1.5 text-stone-400 hover:text-[color:var(--accent)] transition-colors"
            >
              <Speaker size={16} strokeWidth={2.5} aria-hidden />
            </button>
          </Tooltip>
        )}
        {canGhost && (
          <Tooltip text={ghostToggleLabel ? `Ghost mode (${ghostToggleLabel})` : "Ghost mode"}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!canGhostRef.current) return;
                noteManualToggle();
                setGhostMode(true);
              }}
              className="p-1.5 text-stone-400 hover:text-white transition-colors"
              aria-label="Ghost mode: clicks pass through to the window behind"
            >
              <Ghost size={16} strokeWidth={2.5} aria-hidden />
            </button>
          </Tooltip>
        )}
        <Tooltip text={isPinned ? "Unpin Window" : "Pin Window"} disabled={isSmallMode || isCompactMode}>
          <button
            onClick={async () => {
              const newPinned = !isPinned;
              setIsPinned(newPinned);
              localStorage.setItem("miniplayer-pinned", newPinned.toString());
              await getCurrentWindow().setAlwaysOnTop(newPinned);
            }}
            className={`p-1.5 transition-colors ${isPinned ? 'text-[color:var(--accent)]' : 'text-stone-400 hover:text-white'}`}
          >
            <Pin size={16} strokeWidth={2.5} className={isPinned ? 'fill-current' : ''} />
          </button>
        </Tooltip>

        <Tooltip text="Close Player" disabled={isSmallMode || isCompactMode}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void closeVideoMiniFromMini();
            }}
            className="p-1.5 text-stone-400 hover:text-white transition-colors"
          >
            <Icon icon="tabler:x" width={18} height={18} />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
