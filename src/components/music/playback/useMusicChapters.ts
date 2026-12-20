import { useCallback, useMemo, useRef } from "react";
import {
  chapterAtTime,
  nextChapterIndex,
  normalizeChapters,
  prevChapterIndex,
} from "@/chapters";
import { useRuforgeStore } from "@/store/ruforgeStore";

export function useMusicChapters(
  duration: number,
  currentTime: number,
  seek: (seconds: number) => void,
) {
  const playingFile = useRuforgeStore((s) => s.playingFile);
  // Chapter jumps read the time here so they stay stable across the ~4Hz time ticks.
  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;

  const chapters = useMemo(() => {
    if (!playingFile?.chapters) return null;
    const dur = duration > 0 ? duration : playingFile.duration;
    return normalizeChapters(playingFile.chapters, dur);
  }, [playingFile, duration]);

  const jumpPrevChapter = useCallback(() => {
    if (!chapters) return;
    const active = chapterAtTime(chapters, currentTimeRef.current);
    const idx = active?.index ?? 0;
    const prev = prevChapterIndex(chapters, idx);
    if (prev !== null) seek(chapters[prev].start_time);
  }, [chapters, seek]);

  const jumpNextChapter = useCallback(() => {
    if (!chapters) return;
    const active = chapterAtTime(chapters, currentTimeRef.current);
    const idx = active?.index ?? 0;
    const next = nextChapterIndex(chapters, idx);
    if (next !== null) seek(chapters[next].start_time);
  }, [chapters, seek]);

  return { hasChapters: !!(chapters && chapters.length >= 2), jumpPrevChapter, jumpNextChapter };
}
