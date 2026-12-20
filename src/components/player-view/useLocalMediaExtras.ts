import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Chapter, FfprobeHint } from "../../types";
import { useRuforgeStore } from "../../store/ruforgeStore";
import { type HeatmapPoint } from "../player/ScrubHeatmap";
import { mostReplayedRange } from "../player/mostReplayedRange";

export function useLocalMediaExtras(filePath: string, audioOnly: boolean) {
  const [heatmap, setHeatmap] = useState<HeatmapPoint[]>([]);
  const mostReplayed = useMemo(() => mostReplayedRange(heatmap), [heatmap]);
  const [fetchedChapters, setFetchedChapters] = useState<Chapter[] | null>(null);
  useEffect(() => {
    setHeatmap([]);
    setFetchedChapters(null);
    if (audioOnly) return;
    let cancelled = false;
    const { settings: s } = useRuforgeStore.getState();
    void invoke<{ heatmap: HeatmapPoint[]; chapters: Chapter[] }>("local_media_youtube_extras", {
      path: filePath,
      browserCookies: s.browserContext || null,
      cookieFile: s.cookieFile || null,
    })
      .then((extras) => {
        if (cancelled) return;
        setHeatmap(extras.heatmap);
        if (extras.chapters.length >= 2) setFetchedChapters(extras.chapters);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [filePath, audioOnly]);

  /** Warm ffprobe disk cache; results are not shown in the player UI. */
  useEffect(() => {
    void invoke<FfprobeHint>("probe_local_media_ffprobe", {
      mediaPath: filePath,
      forceRefresh: false,
    }).catch(() => {});
  }, [filePath]);

  return { heatmap, mostReplayed, fetchedChapters };
}
