import { useState, useEffect, useRef, useCallback } from "react";
import { useMiniAutoGhost, useMiniArrange } from "@games";
import { formatChord, resolveBindings } from "@/lib/hotkeys";
import { nextChapterIndex, prevChapterIndex, type NormalizedChapter } from "@/chapters";
import { crossedChapterEnd } from "@/lib/ghostHud";
import type { RuforgeSettings } from "@/store/types";
import type { MiniPlaybackCore } from "./useMiniPlaybackCore";
import type { useMiniScrub } from "./useMiniScrub";

export function useMiniGhost({
  core,
  settings,
  ghostMode,
  setGhostMode,
  ghostModeRef,
  isLargeMode,
  scrub,
}: {
  core: MiniPlaybackCore;
  settings: RuforgeSettings;
  ghostMode: boolean;
  setGhostMode: React.Dispatch<React.SetStateAction<boolean>>;
  ghostModeRef: React.MutableRefObject<boolean>;
  isLargeMode: boolean;
  scrub: ReturnType<typeof useMiniScrub>;
}) {
  const { playingFile, playingAudioOnly, loopMode, seekToTimeSeconds } = core;
  const { chapters, activeChapter } = scrub;

  /** Last natural-playback time; cleared on every seek so a jump never reads as playing through a chapter end. */
  const ghostPrevTimeRef = useRef<number | null>(null);
  const ghostChapterPauseRef = useRef<{
    enabled: boolean;
    chapters: NormalizedChapter[] | null;
    seek: (t: number) => void;
  }>({ enabled: false, chapters: null, seek: () => {} });
  const [chapterDone, setChapterDone] = useState<{ next: number; total: number; nonce: number } | null>(null);

  const checkGhostChapterPause = (v: HTMLMediaElement, t: number) => {
    const prev = ghostPrevTimeRef.current;
    ghostPrevTimeRef.current = t;
    const { enabled, chapters: chs, seek } = ghostChapterPauseRef.current;
    if (!enabled || !chs || v.paused) return;
    // timeupdate fires about 4x a second; anything well past that is a seek, not playback.
    const done = crossedChapterEnd(chs, prev, t, 1.5 * Math.max(1, v.playbackRate));
    if (done === null) return;
    v.pause();
    seek(chs[done + 1]!.start_time);
    setChapterDone((d) => ({ next: done + 1, total: chs.length, nonce: (d?.nonce ?? 0) + 1 }));
  };

  const [ghostHudStep, setGhostHudStep] = useState(0);

  const jumpPrevChapter = useCallback(() => {
    if (!chapters) return;
    const prev = prevChapterIndex(chapters, activeChapter?.index ?? 0);
    seekToTimeSeconds(prev !== null ? chapters[prev]!.start_time : 0);
    setGhostHudStep((n) => n + 1);
  }, [chapters, activeChapter?.index, seekToTimeSeconds]);

  const jumpNextChapter = useCallback(() => {
    if (!chapters) return;
    const next = nextChapterIndex(chapters, activeChapter?.index ?? 0);
    if (next !== null) seekToTimeSeconds(chapters[next]!.start_time);
    setGhostHudStep((n) => n + 1);
  }, [chapters, activeChapter?.index, seekToTimeSeconds]);

  const canGhost = isLargeMode && Boolean(playingFile);
  const canGhostRef = useRef(canGhost);
  canGhostRef.current = canGhost;

  useEffect(() => {
    if (!canGhost) setGhostMode(false);
  }, [canGhost, setGhostMode]);

  const { ghostOpacity, noteManualToggle } = useMiniAutoGhost({
    settings,
    canGhost,
    ghostMode,
    setGhostMode,
  });

  useMiniArrange({
    ghostModeRef,
    setGhostMode,
    ghostOpacity,
  });

  ghostChapterPauseRef.current = {
    enabled: ghostMode && settings.ghostPauseAtChapterEnd && loopMode !== "one" && !playingAudioOnly,
    chapters,
    seek: seekToTimeSeconds,
  };

  const ghostHudIndex = activeChapter?.index ?? -1;
  useEffect(() => {
    setChapterDone((d) => (d && d.next === ghostHudIndex ? d : null));
  }, [ghostHudIndex]);
  useEffect(() => {
    setChapterDone(null);
  }, [loopMode, ghostOpacity, ghostHudStep, ghostMode]);

  const ghostToggleChords = resolveBindings("player.ghostMode", settings.hotkeyBindings);
  const ghostToggleLabel = ghostToggleChords[0] ? formatChord(ghostToggleChords[0]) : null;

  return {
    canGhost,
    canGhostRef,
    ghostOpacity,
    noteManualToggle,
    ghostPrevTimeRef,
    checkGhostChapterPause,
    chapterDone,
    ghostHudStep,
    ghostHudIndex,
    jumpPrevChapter,
    jumpNextChapter,
    ghostToggleChords,
    ghostToggleLabel,
  };
}
