import { useMemo } from "react";
import type { Chapter } from "../../types";
import { chapterAtTime, normalizeChapters } from "../../chapters";
import { chaptersFromDescription } from "@/lib/videoDescription";
import type { PlayerCore } from "./types";

export function usePlayerChapters(
  { file, duration, currentTime }: PlayerCore,
  fetchedChapters: Chapter[] | null,
  descriptionText: string | null,
) {
  const chapters = useMemo(() => {
    const dur =
      isFinite(duration) && duration > 0
        ? duration
        : file.duration > 0
          ? file.duration
          : 0;
    const real = normalizeChapters(file.chapters?.length ? file.chapters : fetchedChapters, dur);
    return real ?? normalizeChapters(chaptersFromDescription(descriptionText, dur), dur);
  }, [file.chapters, fetchedChapters, file.duration, duration, descriptionText]);

  const activeChapter = useMemo(
    () => (chapters ? chapterAtTime(chapters, currentTime) : null),
    [chapters, currentTime],
  );

  return { chapters, activeChapter };
}
