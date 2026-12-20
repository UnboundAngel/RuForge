import { useCallback, cloneElement, isValidElement, type Dispatch, type SetStateAction } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Icon } from "@iconify/react";
import {
  Volume2,
  Volume1,
  VolumeX,
  Maximize2,
  Minimize2,
  Ellipsis,
  MessageSquare,
  Brackets,
} from "lucide-react";
import type { LoopMode } from "@/playbackLoopStorage";
import type { MediaFile } from "../../types";
import { useRuforgeStore } from "../../store/ruforgeStore";
import type { SectionLoop } from "../player/ScrubLoopRange";
import { SpeedIcon } from "../player/SpeedIcon";
import { PlayPauseMorphIcon } from "@/components/ui/PlayPauseMorphIcon";
import { LoopModeSwapIcon } from "../ui/LoopModeSwapIcon";
import { PLAYER_PLAYBACK_SPEEDS } from "../../hooks/usePlayerKeyboardShortcuts";
import { PlayerBarGroupBubble, PlayerBarInnerButton, PlayerBarTextBubble } from "../player/PlayerBarCluster";
import { playerBarSoloBtnClass } from "../player/playerBarClasses";
import { PlayerBarVolumeBubble } from "../player/PlayerBarVolumeBubble";
import { ChapterMapPill } from "../player/chapter-map/ChapterMapPill";
import { PlayerMoreMenu } from "../player/more-menu/PlayerMoreMenu";
import { playerMenuActions } from "../player/more-menu/playerMenuActions";
import { formatTime } from "./formatTime";
import type { PlayerCore } from "./types";
import type { usePlayerSubtitles } from "./usePlayerSubtitles";
import type { usePlayerTransport } from "./usePlayerTransport";
import type { usePlayerSponsorBlock } from "./usePlayerSponsorBlock";
import type { usePlayerChapters } from "./usePlayerChapters";
import type { useScrubberGeometry } from "./useScrubberGeometry";

const Tooltip = ({ text, children, className = "" }: { text: string; children: React.ReactNode; className?: string }) => (
  <div className={`relative inline-flex items-center justify-center ${className}`} data-tooltip={text}>
    {isValidElement<{ "aria-label"?: string }>(children) ? cloneElement(children, { "aria-label": text }) : children}
  </div>
);

export function ControlsBar({
  core,
  transport,
  subs,
  sponsorBlock,
  chapterNav,
  scrubberThumbs,
  scrubDuration,
  sectionLoop,
  cycleSectionLoop,
  volume,
  isMuted,
  loopMode,
  isVolumeDragging,
  onVolumeDragChange,
  playbackSpeed,
  setPlaybackSpeed,
  showSpeedMenu,
  setShowSpeedMenu,
  showPlayerMoreMenu,
  setShowPlayerMoreMenu,
  showChapterMap,
  setShowChapterMap,
  showPlaylist,
  setShowPlaylist,
  commentsActive,
  toggleCommentsPanel,
  folderAudioPlaylist,
}: {
  core: PlayerCore;
  transport: ReturnType<typeof usePlayerTransport>;
  subs: ReturnType<typeof usePlayerSubtitles>;
  sponsorBlock: ReturnType<typeof usePlayerSponsorBlock>;
  chapterNav: ReturnType<typeof usePlayerChapters> & {
    jumpPrevChapter: () => void;
    jumpNextChapter: () => void;
    seekToTimeSeconds: (t: number) => void;
  };
  scrubberThumbs: ReturnType<typeof useScrubberGeometry>["scrubberThumbs"];
  scrubDuration: number;
  sectionLoop: SectionLoop | null;
  cycleSectionLoop: () => void;
  volume: number;
  isMuted: boolean;
  loopMode: LoopMode;
  isVolumeDragging: boolean;
  onVolumeDragChange: (dragging: boolean) => void;
  playbackSpeed: number;
  setPlaybackSpeed: (speed: number) => void;
  showSpeedMenu: boolean;
  setShowSpeedMenu: Dispatch<SetStateAction<boolean>>;
  showPlayerMoreMenu: boolean;
  setShowPlayerMoreMenu: Dispatch<SetStateAction<boolean>>;
  showChapterMap: boolean;
  setShowChapterMap: (open: boolean) => void;
  showPlaylist: boolean;
  setShowPlaylist: (open: boolean) => void;
  commentsActive: boolean;
  toggleCommentsPanel: () => void;
  folderAudioPlaylist: MediaFile[];
}) {
  const { file, audioOnly, audioDelegated, isPaused, currentTime, duration } = core;
  const { togglePlay, skip, changeVolume, toggleFullscreen, handlePopOut, isFullscreen } = transport;
  const { chapters, activeChapter, jumpPrevChapter, jumpNextChapter, seekToTimeSeconds } = chapterNav;
  const setMuted = useRuforgeStore((s) => s.setMuted);
  const cycleLoopMode = useRuforgeStore((s) => s.cycleLoopMode);
  const setPlayingFile = useRuforgeStore((s) => s.setPlayingFile);
  const settings = useRuforgeStore((s) => s.settings);
  const closePlayerMoreMenu = useCallback(() => setShowPlayerMoreMenu(false), [setShowPlayerMoreMenu]);
  const VolumeIconCmp = isMuted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  const volumeIconClass = isMuted ? "w-5 h-5 text-red-500" : "w-5 h-5";

  return (
    <div className="relative z-30 mt-2 pointer-events-auto min-w-0">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0 shrink">
          <Tooltip text={isPaused ? "Play" : "Pause"}>
            <button
              type="button"
              onClick={togglePlay}
              className={playerBarSoloBtnClass}
            >
              <PlayPauseMorphIcon playing={!isPaused} size={22} />
            </button>
          </Tooltip>

          <Tooltip text={isMuted ? "Unmute" : "Mute"} className="shrink-0">
            <PlayerBarVolumeBubble
              muted={isMuted}
              volume={volume}
              isDragging={isVolumeDragging}
              onToggleMute={() => setMuted(!isMuted)}
              onVolume={changeVolume}
              onDragChange={onVolumeDragChange}
              icon={<VolumeIconCmp className={volumeIconClass} />}
            />
          </Tooltip>

          <PlayerBarTextBubble className="hidden sm:inline-flex">
            {formatTime(currentTime)} / {isFinite(duration) ? formatTime(duration) : "0:00"}
          </PlayerBarTextBubble>

          {activeChapter && chapters && (
            <ChapterMapPill
              chapters={chapters}
              activeIndex={activeChapter.index}
              open={showChapterMap}
              onOpenChange={setShowChapterMap}
              onSeek={seekToTimeSeconds}
              onPrev={jumpPrevChapter}
              onNext={jumpNextChapter}
              spritePaths={scrubberThumbs}
              duration={scrubDuration}
              formatTime={formatTime}
            />
          )}
        </div>

        <PlayerBarGroupBubble>
          <Tooltip text="Rewind 15s">
            <PlayerBarInnerButton onClick={() => skip(-15)}>
              <Icon icon="tabler:rewind-backward-15" width={20} />
            </PlayerBarInnerButton>
          </Tooltip>
          <Tooltip text="Forward 15s">
            <PlayerBarInnerButton onClick={() => skip(15)}>
              <Icon icon="tabler:rewind-forward-15" width={20} />
            </PlayerBarInnerButton>
          </Tooltip>
          <Tooltip text="Loop">
            <PlayerBarInnerButton
              onClick={() => cycleLoopMode()}
              className={loopMode !== "off" ? "text-[color:var(--accent)]" : ""}
            >
              <LoopModeSwapIcon mode={loopMode} size={18} />
            </PlayerBarInnerButton>
          </Tooltip>
          {!audioDelegated && (
            <Tooltip
              text={
                !sectionLoop
                  ? "Loop a section: set start"
                  : sectionLoop.end == null
                    ? "Set loop end"
                    : "Stop section loop"
              }
            >
              <PlayerBarInnerButton
                onClick={cycleSectionLoop}
                className={sectionLoop ? "text-[color:var(--accent)]" : ""}
              >
                <Brackets className={`w-[18px] h-[18px] ${sectionLoop && sectionLoop.end == null ? "opacity-60" : ""}`} />
              </PlayerBarInnerButton>
            </Tooltip>
          )}
          <div className="relative">
            <Tooltip text="Playback speed">
              <PlayerBarInnerButton
                onClick={() => { setShowSpeedMenu((s) => !s); setShowPlayerMoreMenu(false); }}
                className={showSpeedMenu ? "bg-white/[0.11]" : ""}
              >
                <SpeedIcon speed={playbackSpeed} className="w-4 h-4" />
              </PlayerBarInnerButton>
            </Tooltip>
            <AnimatePresence>
              {showSpeedMenu && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.95 }}
                  transition={{ duration: 0.15 }}
                  className="absolute bottom-full mb-2 right-0 bg-[#282828] rounded-xl overflow-hidden shadow-2xl min-w-[120px] z-[110] py-1"
                >
                  {PLAYER_PLAYBACK_SPEEDS.map((speed) => (
                    <button
                      key={speed}
                      type="button"
                      onClick={() => { setPlaybackSpeed(speed); setShowSpeedMenu(false); }}
                      className={`w-full px-4 py-2 text-left text-[13px] font-medium transition-colors ${
                        playbackSpeed === speed ? "text-white bg-white/10" : "text-white/70 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      {speed === 1 ? "Normal" : `${speed}`}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <PlayerMoreMenu
            open={showPlayerMoreMenu}
            onClose={closePlayerMoreMenu}
            trigger={
              <Tooltip text="More controls">
                <PlayerBarInnerButton
                  onClick={() => { setShowPlayerMoreMenu((s) => !s); setShowSpeedMenu(false); }}
                  className={showPlayerMoreMenu || showPlaylist ? "bg-white/[0.11]" : ""}
                >
                  <Ellipsis className="w-4 h-4" />
                </PlayerBarInnerButton>
              </Tooltip>
            }
            actions={playerMenuActions({
              file,
              audioOnly,
              subtitleTracks: subs.subtitleTracks,
              subtitleLang: subs.isSubtitlesEnabled ? subs.selectedSubtitleLang : null,
              onPickSubtitle: subs.pickSubtitle,
              upNext: { active: showPlaylist, onToggle: () => setShowPlaylist(!showPlaylist) },
              comments: { active: commentsActive, onToggle: toggleCommentsPanel },
              order: folderAudioPlaylist,
              onPlayFile: setPlayingFile,
              onCopyTranscript: subs.copyTranscript,
              sponsorBlockOn: settings.sponsorBlockEnabled,
              onRefreshSponsorBlock: sponsorBlock.refreshSegments,
            })}
          />
          <Tooltip text="Mini player">
            <PlayerBarInnerButton onClick={handlePopOut}>
              <Icon icon="material-symbols:ad-group-outline" className="w-4 h-4" />
            </PlayerBarInnerButton>
          </Tooltip>
          {!audioOnly && (
            <Tooltip text="Description and comments">
              <PlayerBarInnerButton
                onClick={toggleCommentsPanel}
                className={commentsActive ? "text-[color:var(--accent)]" : ""}
              >
                <MessageSquare className="w-4 h-4" />
              </PlayerBarInnerButton>
            </Tooltip>
          )}
          <Tooltip text={isFullscreen ? "Exit fullscreen" : "Fullscreen"}>
            <PlayerBarInnerButton onClick={toggleFullscreen}>
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </PlayerBarInnerButton>
          </Tooltip>
        </PlayerBarGroupBubble>
      </div>
    </div>
  );
}
