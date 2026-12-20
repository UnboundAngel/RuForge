import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { LoopMode } from "@/playbackLoopStorage";
import type { MediaFile } from "../../types";
import { useRuforgeStore } from "../../store/ruforgeStore";
import { readAudioAutoAdvanceFolder } from "../../audioPlaybackPrefs";
import { playlistLoopNext } from "../../lib/playlistPlayback";
import { nextQueuedVideo } from "../../lib/videoQueue";
import { playlistVideoEnded } from "../../lib/playlistSession";
import { closeVideoWatchSession } from "../../lib/videoWatchActivity";
import { writePlaybackPos } from "../../playbackStorage";
import type { SectionLoop } from "../player/ScrubLoopRange";
import type { PlayerCore } from "./types";
import type { usePlayerEndScreen } from "./usePlayerEndScreen";

export function usePlaybackEnded(
  { file, audioOnly, mediaRef, setIsPaused }: PlayerCore,
  end: ReturnType<typeof usePlayerEndScreen>,
  opts: {
    loopMode: LoopMode;
    inVideoPlaylist: boolean;
    folderAudioPlaylist: MediaFile[];
    audioLibrarySorted: MediaFile[];
    videoLibrarySorted: MediaFile[];
    sectionLoopRef: MutableRefObject<SectionLoop | null>;
    setShowControls: Dispatch<SetStateAction<boolean>>;
  },
) {
  const { loopMode, inVideoPlaylist, folderAudioPlaylist, audioLibrarySorted, videoLibrarySorted, sectionLoopRef, setShowControls } = opts;
  const {
    playlistAutoplay,
    ensureEndSuggestions,
    applyVideoOutputWithFade,
    endFadeGainRef,
    setEndDimOpacity,
    setEndCardHovered,
    setEndScreen,
  } = end;
  const setPlayingFile = useRuforgeStore((s) => s.setPlayingFile);

  return useCallback(() => {
    if (loopMode === "one") return;
    const m = mediaRef.current;
    const loop = sectionLoopRef.current;
    if (m && loop?.end != null) {
      m.currentTime = loop.start;
      void m.play().catch(() => {});
      return;
    }
    if (m && isFinite(m.duration) && m.duration > 0) {
      writePlaybackPos(file.path, m.duration, m.duration);
    }
    if (!audioOnly) {
      closeVideoWatchSession("completed");
      playlistVideoEnded(file);
      if (loopMode === "all") {
        const vi = videoLibrarySorted.findIndex((f) => f.path === file.path);
        const loopNext = nextQueuedVideo(file) ?? (inVideoPlaylist
          ? playlistLoopNext(file, folderAudioPlaylist)
          : vi >= 0 ? videoLibrarySorted[(vi + 1) % videoLibrarySorted.length]! : null);
        if (loopNext) {
          setPlayingFile(loopNext);
          return;
        }
        setIsPaused(true);
        return;
      }
      const suggestions = ensureEndSuggestions();
      endFadeGainRef.current = 0;
      applyVideoOutputWithFade();
      setEndDimOpacity(1);
      setEndCardHovered(false);
      if (suggestions.length === 0) {
        setEndScreen(null);
        setIsPaused(true);
        return;
      }
      setIsPaused(true);
      setShowControls(true);
      setEndScreen({
        phase: "ended",
        suggestions,
        autoplayArmed: playlistAutoplay ?? readAudioAutoAdvanceFolder(),
      });
      return;
    }
    const advanceTo = (nextFile: MediaFile) => {
      setPlayingFile(nextFile);
    };
    if (loopMode === "all") {
      const idx = folderAudioPlaylist.findIndex((f) => f.path === file.path);
      if (idx >= 0 && folderAudioPlaylist.length > 0) {
        advanceTo(folderAudioPlaylist[(idx + 1) % folderAudioPlaylist.length]!);
        return;
      }
    }
    if (!readAudioAutoAdvanceFolder()) {
      setIsPaused(true);
      return;
    }
    const idx = folderAudioPlaylist.findIndex((f) => f.path === file.path);
    const folderNeighbor =
      idx >= 0 && idx < folderAudioPlaylist.length - 1 ? folderAudioPlaylist[idx + 1] : null;
    if (folderNeighbor) {
      advanceTo(folderNeighbor);
      return;
    }
    const li = audioLibrarySorted.findIndex((f) => f.path === file.path);
    const libNext = li >= 0 && li < audioLibrarySorted.length - 1 ? audioLibrarySorted[li + 1] : null;
    if (libNext) {
      advanceTo(libNext);
      return;
    }
    setIsPaused(true);
  }, [
    loopMode,
    file,
    inVideoPlaylist,
    playlistAutoplay,
    audioOnly,
    folderAudioPlaylist,
    audioLibrarySorted,
    videoLibrarySorted,
    ensureEndSuggestions,
    applyVideoOutputWithFade,
    setPlayingFile,
    endFadeGainRef,
    mediaRef,
    sectionLoopRef,
    setEndCardHovered,
    setEndDimOpacity,
    setEndScreen,
    setIsPaused,
    setShowControls,
  ]);
}
