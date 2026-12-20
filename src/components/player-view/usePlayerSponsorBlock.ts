import { useCallback } from "react";
import { useRuforgeStore } from "../../store/ruforgeStore";
import type { SponsorBlockSkipCategory } from "../../sponsorBlock";
import { useSponsorBlockPlayback } from "../../hooks/useSponsorBlockPlayback";
import type { PlayerCore } from "./types";

export function usePlayerSponsorBlock(
  { file, currentTime, audioDelegated, mediaRef }: PlayerCore,
  seekToTimeSeconds: (t: number) => void,
) {
  const settings = useRuforgeStore((s) => s.settings);
  const bumpSponsorBlockStat = useRuforgeStore((s) => s.bumpSponsorBlockStat);

  const onSbAppearance = useCallback(
    (cat: SponsorBlockSkipCategory) => {
      bumpSponsorBlockStat(cat, "appearances");
    },
    [bumpSponsorBlockStat],
  );

  const onSbManualSkip = useCallback(
    (cat: SponsorBlockSkipCategory) => {
      bumpSponsorBlockStat(cat, "manualSkips");
    },
    [bumpSponsorBlockStat],
  );

  const onSbDemoteUndo = useCallback(
    (cat: SponsorBlockSkipCategory) => {
      bumpSponsorBlockStat(cat, "undoSignals");
    },
    [bumpSponsorBlockStat],
  );

  // Delegated audio plays in the host, so speeding up the local element would desync picture and sound.
  const getSbMediaElement = useCallback(
    () => (audioDelegated ? null : mediaRef.current),
    [audioDelegated, mediaRef],
  );

  return useSponsorBlockPlayback({
    file,
    currentTime,
    enabled: settings.sponsorBlockEnabled,
    settings,
    seekTo: seekToTimeSeconds,
    onManualSkip: onSbManualSkip,
    onAppearance: onSbAppearance,
    onDemoteUndo: onSbDemoteUndo,
    getMediaElement: getSbMediaElement,
  });
}
