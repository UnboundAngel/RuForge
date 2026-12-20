import { useCallback } from "react";
import { useSponsorBlockPlayback } from "@/hooks/useSponsorBlockPlayback";
import type { SponsorBlockSkipCategory } from "@/sponsorBlock";
import { loadMergedSettings, type RuforgeSettings } from "@/store/types";
import type { MediaFile } from "@/types";
import type { MiniPlaybackCore } from "./useMiniPlaybackCore";

const SPONSORBLOCK_STUB_FILE: MediaFile = {
  name: "",
  path: "",
  size: 0,
  created: 0,
  duration: 0,
  thumbnailPath: null,
  ruforgePosterPath: null,
  subtitlePath: null,
  chapters: null,
  downloadMetadataHint: null,
  sourceUrl: null,
  sourceId: null,
};

export function useMiniSponsorBlock({
  core,
  settings,
  setSettings,
  isLargeMode,
  isSmallMode,
}: {
  core: MiniPlaybackCore;
  settings: RuforgeSettings;
  setSettings: React.Dispatch<React.SetStateAction<RuforgeSettings>>;
  isLargeMode: boolean;
  isSmallMode: boolean;
}) {
  const { playingFile, currentTime, duration, mediaRef, seekToTimeSeconds } = core;

  const miniSbScrubBar = Boolean(playingFile) && (isLargeMode || isSmallMode);

  const bumpSbStat = useCallback(
    (cat: SponsorBlockSkipCategory, field: "appearances" | "manualSkips" | "undoSignals") => {
      setSettings((prev) => {
        const fresh = loadMergedSettings();
        const baseStats = fresh.sponsorBlockCategoryStats;
        const cur = baseStats[cat] ?? {
          appearances: 0,
          manualSkips: 0,
          undoSignals: 0,
        };
        const stats = {
          ...baseStats,
          [cat]: { ...cur, [field]: cur[field] + 1 },
        };
        const next = { ...prev, ...fresh, sponsorBlockCategoryStats: stats };
        try {
          localStorage.setItem(
            "ruforge-settings",
            JSON.stringify({ ...fresh, sponsorBlockCategoryStats: stats }),
          );
        } catch {
          /* ignore */
        }
        return next;
      });
    },
    [setSettings],
  );

  const onSbAppearance = useCallback(
    (cat: SponsorBlockSkipCategory) => {
      bumpSbStat(cat, "appearances");
    },
    [bumpSbStat],
  );

  const onSbManualSkip = useCallback(
    (cat: SponsorBlockSkipCategory) => {
      bumpSbStat(cat, "manualSkips");
    },
    [bumpSbStat],
  );

  const onSbDemoteUndo = useCallback(
    (cat: SponsorBlockSkipCategory) => {
      bumpSbStat(cat, "undoSignals");
    },
    [bumpSbStat],
  );

  const getSbMediaElement = useCallback(() => mediaRef.current, [mediaRef]);

  const sponsorBlock = useSponsorBlockPlayback({
    file: playingFile ?? SPONSORBLOCK_STUB_FILE,
    currentTime,
    enabled:
      settings.sponsorBlockEnabled &&
      miniSbScrubBar &&
      Boolean(playingFile?.sourceId?.trim()),
    settings,
    seekTo: seekToTimeSeconds,
    onManualSkip: onSbManualSkip,
    onAppearance: onSbAppearance,
    onDemoteUndo: onSbDemoteUndo,
    getMediaElement: getSbMediaElement,
  });

  const scrubDuration =
    isFinite(duration) && duration > 0
      ? duration
      : playingFile && playingFile.duration > 0
        ? playingFile.duration
        : 0;

  const sbOverlayActive =
    settings.sponsorBlockEnabled && miniSbScrubBar && scrubDuration > 0;

  return { sponsorBlock, scrubDuration, sbOverlayActive, miniSbScrubBar };
}
