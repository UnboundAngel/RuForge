import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@iconify/react";
import { Ban } from "lucide-react";
import { MarqueeText } from "@/components/downloader/DownloadJobQueuePanel";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { DownloadJob } from "@/downloadQueue";
import { useMainAudioCurrentTime } from "@/playback/mainAudioPlaybackContext";
import { trackCoverPathChain } from "@/albumCoverPath";
import { FallbackImg } from "@/components/ui/FallbackImg";
import { cn } from "@/lib/utils";
import { artistKeyFromFile, rawArtistFromFile } from "./musicArtist";
import { loopModeAriaLabel } from "@/playbackLoopStorage";
import { MusicVolumeControl } from "./MusicVolumeControl";
import { MusicLikeButton } from "./MusicLikeButton";
import { usePlayNowDrop } from "./usePlayNowDrop";
import { LoopModeSwapIcon } from "@/components/ui/LoopModeSwapIcon";
import { PlayPauseMorphIcon } from "@/components/ui/PlayPauseMorphIcon";
import { MusicLyricsBarButton } from "./MusicLyricsBarButton";
import { MusicBarMoreMenu } from "./MusicBarMoreMenu";
import { NowPlayingScrubber } from "./NowPlayingScrubber";

/** Dim icons only — root opacity creates a stacking context that loses hits to neighbor overflow. */
const barBtnClass =
  "flex h-8 w-8 shrink-0 items-center justify-center [&>*]:opacity-60 hover:[&>*]:opacity-100 [&>*]:transition-opacity";

type Props = {
  paused: boolean;
  duration: number;
  expanded: boolean;
  lyricsOpen: boolean;
  lyricsAvailable: boolean;
  playbackSpeed: number;
  crossfadeSec: number;
  hasChapters: boolean;
  hasPrevInQueue: boolean;
  hasNextInQueue: boolean;
  onTogglePlay: () => void;
  onSkipPrev: () => void;
  onSkipNext: () => void;
  onJumpPrevChapter: () => void;
  onJumpNextChapter: () => void;
  onSetPlaybackSpeed: (speed: number) => void;
  onSetCrossfadeSec: (sec: number) => void;
  onBeginScrub: () => void;
  onReleaseScrub: (seconds: number) => void;
  onToggleExpand: () => void;
  onToggleLyrics: () => void;
  /** Right panel toggle: omit to hide the button. */
  rightPanelOpen?: boolean;
  onToggleRightPanel?: () => void;
};

function isActiveDownloadJob(j: DownloadJob): boolean {
  return j.status === "queued" || j.status === "downloading" || j.status === "paused";
}

export function NowPlayingBar({
  paused,
  duration,
  expanded,
  lyricsOpen,
  lyricsAvailable,
  playbackSpeed,
  crossfadeSec,
  hasChapters,
  hasPrevInQueue,
  hasNextInQueue,
  onTogglePlay,
  onSkipPrev,
  onSkipNext,
  onJumpPrevChapter,
  onJumpNextChapter,
  onSetPlaybackSpeed,
  onSetCrossfadeSec,
  onBeginScrub,
  onReleaseScrub,
  onToggleExpand,
  onToggleLyrics,
  rightPanelOpen,
  onToggleRightPanel,
}: Props) {
  const currentTime = useMainAudioCurrentTime();
  const playingFile = useRuforgeStore((s) => s.playingFile);
  const volume = useRuforgeStore((s) => s.volume);
  const isMuted = useRuforgeStore((s) => s.isMuted);
  const loopMode = useRuforgeStore((s) => s.loopMode);
  const musicShuffleOn = useRuforgeStore((s) => s.musicShuffleOn);
  const setVolume = useRuforgeStore((s) => s.setVolume);
  const setMuted = useRuforgeStore((s) => s.setMuted);
  const cycleLoopMode = useRuforgeStore((s) => s.cycleLoopMode);
  const toggleMusicShuffle = useRuforgeStore((s) => s.toggleMusicShuffle);
  const handlePopOut = useRuforgeStore((s) => s.handlePopOut);
  const openMusicArtist = useRuforgeStore((s) => s.openMusicArtist);
  const removeDownloadJob = useRuforgeStore((s) => s.removeDownloadJob);

  // Only the yes/no is selected, so download progress events don't re-render the bar.
  const hasActiveDownloads = useRuforgeStore((s) => s.downloadJobs.some(isActiveDownloadJob));

  const handleCancelAllDownloads = useCallback(() => {
    for (const job of useRuforgeStore.getState().downloadJobs.filter(isActiveDownloadJob)) {
      void removeDownloadJob(job.id, { manual: true });
    }
  }, [removeDownloadJob]);

  const [volumeInteractTick, setVolumeInteractTick] = useState(0);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      const stepMag = volume < 0.25 ? 0.02 : 0.05;
      const step = e.deltaY > 0 ? -stepMag : stepMag;
      const next = Math.max(0, Math.min(1, volume + step));
      setVolume(next);
      if (isMuted && next > 0) setMuted(false);
      setVolumeInteractTick((t) => t + 1);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [volume, isMuted, setVolume, setMuted]);

  const toggleLoop = useCallback(() => {
    cycleLoopMode();
  }, [cycleLoopMode]);

  const artist = playingFile ? rawArtistFromFile(playingFile) : "";
  const artistNavKey = playingFile ? artistKeyFromFile(playingFile) : "";

  const playNowDrop = usePlayNowDrop();
  if (!playingFile) return null;

  return (
    <div
      ref={barRef} data-native-wheel {...playNowDrop.attrs} className={cn("shrink-0 transition-[filter] duration-150", playNowDrop.over && "brightness-150")}
      style={{ height: "var(--music-nowplaying-height)", background: "var(--music-shell-chrome)" }}
    >
      <div className="grid h-full grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)_minmax(248px,1.15fr)] items-center gap-x-3 px-4">
        <div className="flex min-w-0 max-w-full w-fit items-center gap-2.5 overflow-hidden">
        <div
          role="button"
          tabIndex={0}
          onClick={onToggleExpand}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onToggleExpand();
            }
          }}
          className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
          aria-label={expanded ? "Collapse player" : "Expand player"}
        >
          <div
            className="w-12 h-12 shrink-0 flex items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-black shadow-md ring-1 ring-white/10"
            style={{ color: "var(--music-text-muted)" }}
          >
            <FallbackImg
              key={playingFile.path}
              src={trackCoverPathChain(playingFile)}
              local
              thumb
              className="block h-full w-full object-cover"
              fallback={
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z" />
                </svg>
              }
            />
          </div>
          <div className="min-w-0 max-w-[min(280px,32vw)]" style={{ color: "var(--music-text-primary)" }}>
            <MarqueeText text={playingFile.name} className="text-sm font-medium leading-tight" layoutKey={playingFile.path} />
            {artist && artistNavKey && (
              <button
                type="button"
                className="text-xs mt-0.5 hover:underline w-full text-left truncate block"
                style={{ color: "var(--music-text-secondary)" }}
                onClick={(e) => {
                  e.stopPropagation();
                  openMusicArtist(artistNavKey);
                }}
              >
                {artist}
              </button>
            )}
          </div>
        </div>
        <MusicLikeButton file={playingFile} className="overflow-visible opacity-100 hover:opacity-100" size={17} />
        </div>

        <div className="relative z-10 flex h-full min-w-0 flex-col items-center justify-end gap-1 pb-2.5 pt-1">
          <div className="relative z-10 flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={toggleMusicShuffle}
              className={cn(barBtnClass, musicShuffleOn && "[&>*]:opacity-100")}
              style={{ color: musicShuffleOn ? "var(--music-accent)" : "var(--music-text-primary)" }}
              aria-label={musicShuffleOn ? "Disable shuffle" : "Enable shuffle"}
              aria-pressed={musicShuffleOn}
            >
              <Icon icon="tabler:arrows-shuffle" width={17} />
            </button>
            <button
              type="button"
              onClick={onSkipPrev}
              disabled={!hasPrevInQueue && currentTime <= 3}
              className={cn(barBtnClass, "disabled:opacity-25")}
              style={{ color: "var(--music-text-primary)" }}
              aria-label="Previous track"
            >
              <Icon icon="tabler:player-track-prev-filled" width={17} />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95"
              style={{ background: "var(--music-text-primary)", color: "var(--music-bg)" }}
              aria-label={paused ? "Play" : "Pause"}
            >
              <PlayPauseMorphIcon playing={!paused} size={16} />
            </button>
            <button
              type="button"
              onClick={onSkipNext}
              disabled={!hasNextInQueue}
              className={cn(barBtnClass, "disabled:opacity-25")}
              style={{ color: "var(--music-text-primary)" }}
              aria-label="Next track"
            >
              <Icon icon="tabler:player-track-next-filled" width={17} />
            </button>
            <button
              type="button"
              onClick={toggleLoop}
              className={cn(barBtnClass, loopMode !== "off" && "[&>*]:opacity-100")}
              style={{ color: loopMode !== "off" ? "var(--music-accent)" : "var(--music-text-primary)" }}
              aria-label={loopModeAriaLabel(loopMode)}
            >
              <LoopModeSwapIcon mode={loopMode} size={16} />
            </button>
          </div>
          <NowPlayingScrubber duration={duration} onBeginScrub={onBeginScrub} onReleaseScrub={onReleaseScrub} />
        </div>

        <div className="flex min-w-0 items-center justify-end gap-1.5 pl-1">
          {hasActiveDownloads && (
            <button
              type="button"
              onClick={handleCancelAllDownloads}
              className={cn(barBtnClass, "[&>*]:opacity-50 hover:[&>*]:opacity-100")}
              style={{ color: "var(--music-text-primary)" }}
              aria-label="Stop all downloads"
            >
              <Ban size={15} />
            </button>
          )}

          <MusicLyricsBarButton
            open={lyricsOpen}
            available={lyricsAvailable}
            onToggle={onToggleLyrics}
            className={barBtnClass}
          />

          {onToggleRightPanel && (
            <button
              type="button"
              onClick={onToggleRightPanel}
              className={cn(barBtnClass, "rf-music-tooltip-anchor")}
              style={{ color: rightPanelOpen ? "var(--music-accent)" : "var(--music-text-primary)" }}
              aria-label={rightPanelOpen ? "Close queue panel" : "Open queue panel"}
              data-tooltip={rightPanelOpen ? "Close queue panel" : "Open queue panel"}
            >
              <Icon icon="material-symbols:queue-music-rounded" width={16} />
            </button>
          )}

          <MusicBarMoreMenu
            className={barBtnClass}
            hasChapters={hasChapters}
            playbackSpeed={playbackSpeed}
            crossfadeSec={crossfadeSec}
            duration={duration}
            onJumpPrevChapter={onJumpPrevChapter}
            onJumpNextChapter={onJumpNextChapter}
            onSetPlaybackSpeed={onSetPlaybackSpeed}
            onSetCrossfadeSec={onSetCrossfadeSec}
          />

          <MusicVolumeControl
            volume={volume}
            isMuted={isMuted}
            onVolume={setVolume}
            onMuted={setMuted}
            interactTick={volumeInteractTick}
          />

          <button
            type="button"
            onClick={() => void handlePopOut(currentTime, { paused, playbackSpeed })}
            className={cn(barBtnClass)}
            style={{ color: "var(--music-text-primary)" }}
            aria-label="Mini player"
          >
            <Icon icon="material-symbols:ad-group-outline" width={16} />
          </button>

          <button
            type="button"
            onClick={onToggleExpand}
            className={cn(barBtnClass)}
            style={{ color: "var(--music-text-primary)" }}
            aria-label={expanded ? "Collapse player" : "Expand player"}
          >
            <Icon icon={expanded ? "tabler:arrows-minimize" : "tabler:arrows-maximize"} width={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
