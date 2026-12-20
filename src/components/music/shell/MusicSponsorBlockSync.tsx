import { useEffect, useRef } from "react";
import { useMainAudioCurrentTime, useMainAudioPlayback } from "@/playback/mainAudioPlaybackContext";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { isAudioOnlyPath } from "@/mediaKind";
import { useSponsorBlockPlayback } from "@/hooks/useSponsorBlockPlayback";
import type { SponsorBlockSegment } from "@/sponsorBlock";
import type { MediaFile } from "@/types";

/**
 * SponsorBlock skipping follows the playhead, so it lives in its own component: the time ticks
 * re-render this instead of the whole shell. The shell only hears about segment changes.
 */
export function MusicSponsorBlockSync({
  musicOnlySkip,
  onSegments,
}: {
  musicOnlySkip: boolean;
  onSegments: (segments: SponsorBlockSegment[]) => void;
}) {
  const playback = useMainAudioPlayback();
  const currentTime = useMainAudioCurrentTime();
  const playingFile = useRuforgeStore((s) => s.playingFile);
  const settings = useRuforgeStore((s) => s.settings);
  const bumpSponsorBlockStat = useRuforgeStore((s) => s.bumpSponsorBlockStat);
  const sbOwnedByMusic =
    !!playingFile && isAudioOnlyPath(playingFile.path);
  const sbPlayback = useSponsorBlockPlayback({
    file: playingFile ?? ({ path: "", sourceId: null } as unknown as MediaFile),
    currentTime,
    enabled: sbOwnedByMusic && settings.sponsorBlockEnabled,
    settings,
    seekTo: playback.seek,
    onManualSkip: (cat) => bumpSponsorBlockStat(cat, "manualSkips"),
    onAppearance: (cat) => bumpSponsorBlockStat(cat, "appearances"),
    onDemoteUndo: (cat) => bumpSponsorBlockStat(cat, "undoSignals"),
  });
  const segments = sbPlayback.segments;
  const { audioEl: primaryAudioEl, seek: playbackSeek } = playback;

  useEffect(() => {
    onSegments(segments);
  }, [segments, onSegments]);

  // Music-only skip: auto-seek past music_offtopic segments when toggle is on.
  // segments is empty until loaded for the current path (no stale cross-track seeks).
  const musicOnlySkippedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!musicOnlySkip) return;
    if (!playingFile) return;
    const primary = primaryAudioEl;
    const ct =
      primary && Number.isFinite(primary.currentTime)
        ? primary.currentTime
        : currentTime;
    for (const seg of segments) {
      if (seg.category !== "music_offtopic") continue;
      if (seg.actionType !== "skip") continue;
      const [start, end] = seg.segment;
      if (ct >= start && ct < end - 0.25) {
        const key = seg.UUID || `${start}-${end}`;
        if (musicOnlySkippedRef.current.has(key)) continue;
        musicOnlySkippedRef.current.add(key);
        playbackSeek(end);
        return;
      }
    }
  }, [musicOnlySkip, currentTime, primaryAudioEl, segments, playingFile, playbackSeek]);

  // Reset music-only-skip seen-set when track changes
  useEffect(() => {
    musicOnlySkippedRef.current.clear();
  }, [playingFile?.path]);

  return null;
}
