import { Ghost } from "lucide-react";
import { LoopModeSwapIcon } from "@/components/ui/LoopModeSwapIcon";
import { GhostChapterEdge, GhostChapterReadout } from "@/components/player/GhostChapterHud";
import { ghostChapterDoneReadout, ghostChapterReadout, ghostEdgeLayout } from "@/lib/ghostHud";
import type { NormalizedChapter } from "@/chapters";
import type { MiniPlaybackCore } from "./useMiniPlaybackCore";
import type { useMiniGhost } from "./useMiniGhost";

export function MiniGhostOverlay({
  core,
  ghost,
  chapters,
  ghostMode,
  ghostFrameInset,
}: {
  core: MiniPlaybackCore;
  ghost: ReturnType<typeof useMiniGhost>;
  chapters: NormalizedChapter[] | null;
  ghostMode: boolean;
  ghostFrameInset: { top: number; right: number };
}) {
  const { playingFile, playingAudioOnly, loopMode, duration, currentTime, isPaused } = core;
  const { ghostToggleLabel, chapterDone, ghostHudIndex, ghostOpacity, ghostHudStep } = ghost;

  const showGhostHud = ghostMode && Boolean(playingFile) && !playingAudioOnly;
  const ghostReadoutText = chapterDone
    ? ghostChapterDoneReadout(chapterDone.next, chapterDone.total)
    : ghostChapterReadout(chapters, ghostHudIndex, loopMode !== "off");
  const ghostEdgeDuration = duration > 0 ? duration : (playingFile?.duration ?? 0);

  return (
    <>
      {ghostMode ? (
        <div
          className="pointer-events-none absolute z-[160] flex items-center gap-1.5 rounded-full bg-black/60 py-1 pl-2 pr-2.5 text-white/85 backdrop-blur-md"
          style={{ top: ghostFrameInset.top + 8, right: ghostFrameInset.right + 8 }}
          aria-live="polite"
        >
          <Ghost size={13} strokeWidth={2.5} aria-hidden />
          <span className="text-[10px] font-black uppercase tracking-widest">Ghost</span>
          {loopMode !== "off" ? (
            <LoopModeSwapIcon mode={loopMode} size={12} className="text-[color:var(--accent)]" />
          ) : null}
          {ghostToggleLabel ? (
            <span className="text-[10px] font-semibold tracking-wide text-white/50">{ghostToggleLabel}</span>
          ) : null}
        </div>
      ) : null}

      {showGhostHud ? (
        <>
          <GhostChapterReadout
            text={ghostReadoutText}
            flashKey={`${ghostHudIndex}|${loopMode}|${ghostOpacity}|${ghostHudStep}|${chapterDone?.nonce ?? 0}`}
            style={{
              top: ghostFrameInset.top + 10,
              left: ghostFrameInset.right + 12,
              right: ghostFrameInset.right + 150,
            }}
          />
          <GhostChapterEdge
            layout={ghostEdgeLayout(chapters, ghostEdgeDuration, currentTime)}
            visible={!isPaused}
            style={{ left: ghostFrameInset.right, right: ghostFrameInset.right, bottom: ghostFrameInset.top }}
          />
        </>
      ) : null}
    </>
  );
}
