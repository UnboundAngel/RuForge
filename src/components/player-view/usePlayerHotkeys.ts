import { useCallback } from "react";
import type { Chapter, MediaFile } from "../../types";
import { nextChapterIndex, prevChapterIndex } from "../../chapters";
import { useRuforgeStore } from "../../store/ruforgeStore";
import { usePlayerKeyboardShortcuts } from "../../hooks/usePlayerKeyboardShortcuts";
import { useVideoSequenceHotkeys } from "../../hooks/useVideoSequence";
import type { PlayerCore } from "./types";

export function usePlayerHotkeys(
  { file, audioOnly }: PlayerCore,
  opts: {
    folderAudioPlaylist: MediaFile[];
    volume: number;
    playbackSpeed: number;
    chapters: Chapter[] | null;
    activeChapterIndex: number | undefined;
    scrubDuration: number;
    seekToTimeSeconds: (t: number) => void;
    togglePlay: () => void;
    skip: (seconds: number) => void;
    changeVolume: (v: number) => void;
    toggleMute: () => void;
    toggleFullscreen: () => void;
    toggleSubtitles: () => void;
    setPlaybackSpeed: (speed: number) => void;
  },
) {
  const {
    folderAudioPlaylist,
    volume,
    playbackSpeed,
    chapters,
    activeChapterIndex,
    scrubDuration,
    seekToTimeSeconds,
    togglePlay,
    skip,
    changeVolume,
    toggleMute,
    toggleFullscreen,
    toggleSubtitles,
    setPlaybackSpeed,
  } = opts;
  const setMuted = useRuforgeStore((s) => s.setMuted);
  const setPlayingFile = useRuforgeStore((s) => s.setPlayingFile);

  const jumpPrevChapter = useCallback(() => {
    if (!chapters) return;
    const idx = activeChapterIndex ?? 0;
    const prev = prevChapterIndex(chapters, idx);
    if (prev !== null) seekToTimeSeconds(chapters[prev].start_time);
    else seekToTimeSeconds(0);
  }, [chapters, activeChapterIndex, seekToTimeSeconds]);

  const jumpNextChapter = useCallback(() => {
    if (!chapters) return;
    const idx = activeChapterIndex ?? 0;
    const next = nextChapterIndex(chapters, idx);
    if (next !== null) seekToTimeSeconds(chapters[next].start_time);
  }, [chapters, activeChapterIndex, seekToTimeSeconds]);

  const seekToPercent = useCallback(
    (fraction: number) => {
      if (scrubDuration <= 0) return;
      seekToTimeSeconds(Math.min(scrubDuration, Math.max(0, scrubDuration * fraction)));
    },
    [scrubDuration, seekToTimeSeconds],
  );

  usePlayerKeyboardShortcuts({
    volume,
    playbackSpeed,
    hasChapters: chapters != null && chapters.length > 0,
    togglePlay,
    skip,
    changeVolume,
    toggleMute,
    setMuted,
    toggleFullscreen,
    cycleLoopMode: () => useRuforgeStore.getState().cycleLoopMode(),
    toggleSubtitles,
    setPlaybackSpeed,
    seekToPercent: scrubDuration > 0 ? seekToPercent : undefined,
    jumpPrevChapter: chapters ? jumpPrevChapter : undefined,
    jumpNextChapter: chapters ? jumpNextChapter : undefined,
  });
  useVideoSequenceHotkeys(file, folderAudioPlaylist, !audioOnly, setPlayingFile);

  return { jumpPrevChapter, jumpNextChapter };
}
