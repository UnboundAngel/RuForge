import { useCallback, useEffect, useRef, useState } from "react";
import { readRightPanelPref, writeRightPanelPref } from "../musicPanelStorage";
import type { RightPanelTab } from "../MusicRightPanel";

export function useMusicRightPanel(playerExpanded: boolean, playingPath: string | null) {
  const [rightPanelOpen, setRightPanelOpen] = useState(() => readRightPanelPref()?.open ?? false);
  const [rightPanelTab, setRightPanelTab] = useState<RightPanelTab>(() => {
    const tab = readRightPanelPref()?.tab ?? "queue";
    return tab === "segments" ? "queue" : tab;
  });
  const [rightPanelMiniHintKey, setRightPanelMiniHintKey] = useState(0);
  const prevRightPanelOpenRef = useRef(rightPanelOpen);
  const prevPlayingPathForNpRef = useRef<string | null>(null);
  const npUserMinimizedRef = useRef(false);
  const rightPanelTabRef = useRef(rightPanelTab);
  rightPanelTabRef.current = rightPanelTab;

  useEffect(() => {
    if (playerExpanded && rightPanelTabRef.current === "segments") setRightPanelTab("queue");
  }, [playerExpanded, playingPath]);

  useEffect(() => {
    const wasOpen = prevRightPanelOpenRef.current;
    prevRightPanelOpenRef.current = rightPanelOpen;
    if (wasOpen && !rightPanelOpen) {
      setRightPanelMiniHintKey((k) => k + 1);
    }
  }, [rightPanelOpen]);

  useEffect(() => {
    const path = playingPath;
    const prev = prevPlayingPathForNpRef.current;
    prevPlayingPathForNpRef.current = path;

    if (!path) {
      npUserMinimizedRef.current = false;
      if (rightPanelTabRef.current === "nowPlaying") {
        setRightPanelOpen(false);
        setRightPanelTab("queue");
      }
      return;
    }

    if (!prev && path) {
      npUserMinimizedRef.current = false;
      if (readRightPanelPref()?.open === false) return;
      setRightPanelTab("nowPlaying");
      setRightPanelOpen(true);
    }
  }, [playingPath]);

  /** Only user actions persist; auto open and close around playback must not overwrite the choice. */
  const openRightPanel = useCallback((tab: RightPanelTab) => {
    if (tab === "nowPlaying") npUserMinimizedRef.current = false;
    setRightPanelTab(tab);
    setRightPanelOpen(true);
    writeRightPanelPref({ open: true, tab });
  }, []);

  const closeRightPanel = useCallback(() => {
    if (rightPanelTabRef.current === "nowPlaying") npUserMinimizedRef.current = true;
    setRightPanelOpen(false);
    writeRightPanelPref({ open: false, tab: rightPanelTabRef.current });
  }, []);

  return {
    rightPanelOpen,
    rightPanelTab,
    rightPanelMiniHintKey,
    openRightPanel,
    closeRightPanel,
  };
}
