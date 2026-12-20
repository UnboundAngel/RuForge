import { useCallback, useRef } from "react";
import { applyMediaOutputState } from "@/applyMediaOutputState";
import {
  runPlayerHotkeyAction,
  usePlayerKeyboardShortcuts,
  type PlayerKeyboardShortcutHandlers,
} from "@/hooks/usePlayerKeyboardShortcuts";
import { useSystemShortcuts, type SystemShortcut } from "@/hooks/useSystemShortcuts";
import { formatChord, GHOST_PLAYBACK_ACTIONS, resolveBindings } from "@/lib/hotkeys";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { usePlayerCenterFeedback } from "@/components/player/usePlayerCenterFeedback";
import type { RuforgeSettings } from "@/store/types";
import type { MiniPlaybackCore } from "./useMiniPlaybackCore";
import type { useMiniGhost } from "./useMiniGhost";
import type { useMiniScrub } from "./useMiniScrub";
import type { useMiniVolume } from "./useMiniVolume";

export function useMiniHotkeys({
  core,
  settings,
  scrub,
  ghost,
  changeVolume,
  toggleSubtitles,
  scrubDuration,
  showCenterFeedback,
  ghostMode,
  setGhostMode,
  ghostModeRef,
}: {
  core: MiniPlaybackCore;
  settings: RuforgeSettings;
  scrub: ReturnType<typeof useMiniScrub>;
  ghost: ReturnType<typeof useMiniGhost>;
  changeVolume: ReturnType<typeof useMiniVolume>["changeVolume"];
  toggleSubtitles: () => void;
  scrubDuration: number;
  showCenterFeedback: ReturnType<typeof usePlayerCenterFeedback>["showFeedback"];
  ghostMode: boolean;
  setGhostMode: React.Dispatch<React.SetStateAction<boolean>>;
  ghostModeRef: React.MutableRefObject<boolean>;
}) {
  const {
    playingFile,
    volumeLabel,
    playbackSpeed,
    setPlaybackSpeed,
    setIsMuted,
    mediaRef,
    endFadeGainRef,
    togglePlay,
    seek,
    cycleLoop,
    seekToTimeSeconds,
  } = core;
  const { chapters } = scrub;
  const { canGhost, canGhostRef, noteManualToggle, jumpPrevChapter, jumpNextChapter, ghostToggleChords } = ghost;

  const seekToPercent = useCallback(
    (fraction: number) => {
      if (scrubDuration <= 0) return;
      seekToTimeSeconds(Math.min(scrubDuration, Math.max(0, scrubDuration * fraction)));
    },
    [scrubDuration, seekToTimeSeconds],
  );

  const playerHotkeyHandlers: PlayerKeyboardShortcutHandlers = {
    enabled: Boolean(playingFile),
    volume: volumeLabel / 100,
    playbackSpeed,
    hasChapters: chapters != null && chapters.length > 0,
    togglePlay,
    skip: seek,
    changeVolume,
    toggleMute: () => {
      setIsMuted((m) => {
        const next = !m;
        const el = mediaRef.current;
        if (el) {
          applyMediaOutputState(el, (volumeLabel / 100) * endFadeGainRef.current, next);
        }
        showCenterFeedback({
          kind: "volume",
          level: volumeLabel / 100,
          muted: next,
        });
        return next;
      });
    },
    setMuted: setIsMuted,
    cycleLoopMode: cycleLoop,
    toggleSubtitles,
    setPlaybackSpeed,
    seekToPercent: scrubDuration > 0 ? seekToPercent : undefined,
    jumpPrevChapter: chapters ? jumpPrevChapter : undefined,
    jumpNextChapter: chapters ? jumpNextChapter : undefined,
  };
  usePlayerKeyboardShortcuts(playerHotkeyHandlers);
  const playerHotkeyHandlersRef = useRef(playerHotkeyHandlers);
  playerHotkeyHandlersRef.current = playerHotkeyHandlers;

  const notify = useRuforgeStore((s) => s.notify);
  const reportTakenChords = useCallback(
    (chords: string[]) => {
      const names = chords.map(formatChord).join(", ");
      notify(`Another app already uses ${names}, so RuForge can't listen for it system-wide.`, "warning");
    },
    [notify],
  );

  const ghostToggleShortcuts: SystemShortcut[] = ghostToggleChords.map((chord) => ({
    chord,
    run: () => {
      if (!canGhostRef.current) return;
      noteManualToggle();
      setGhostMode((on) => !on);
    },
  }));
  useSystemShortcuts(canGhost, ghostToggleShortcuts, reportTakenChords);

  const ghostPlaybackShortcuts: SystemShortcut[] = GHOST_PLAYBACK_ACTIONS.flatMap(({ id, runs }) =>
    resolveBindings(id, settings.hotkeyBindings).map((chord) => ({
      chord,
      run: () => {
        if (!ghostModeRef.current || !canGhostRef.current) return;
        runPlayerHotkeyAction(runs, playerHotkeyHandlersRef.current);
      },
    })),
  );
  useSystemShortcuts(ghostMode, ghostPlaybackShortcuts, reportTakenChords);

  return { playerHotkeyHandlersRef };
}
