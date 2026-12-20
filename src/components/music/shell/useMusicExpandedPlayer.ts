import { useCallback, useEffect, useRef, useState } from "react";
import { readLyrics, sidecarHasLyrics } from "@/lib/lyrics";
import { type IslandSkipDir } from "@/components/island/islandSkipMotion";
import { takeIslandSkipDirForHero } from "@/lib/islandSkipDirection";
import type { MusicDetail } from "@/store/types";
import type { MusicExpandedContextMenuState } from "../MusicExpandedContextMenu";

/** Full-screen player and lyrics state; opening any detail page folds both away. */
export function useMusicExpandedPlayer(musicDetail: MusicDetail | null, playingPath: string | undefined) {
  const [playerExpanded, setPlayerExpanded] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [lyricsAvailable, setLyricsAvailable] = useState(false);
  const [expandedMenu, setExpandedMenu] = useState<MusicExpandedContextMenuState | null>(null);

  useEffect(() => { if (musicDetail) { setPlayerExpanded(false); setLyricsOpen(false); } }, [musicDetail]);

  useEffect(() => {
    if (!playerExpanded) setExpandedMenu(null);
  }, [playerExpanded]);

  useEffect(() => {
    setExpandedMenu(null);
  }, [playingPath]);

  useEffect(() => {
    const path = playingPath;
    if (!path) {
      setLyricsAvailable(false);
      return;
    }
    let cancelled = false;
    void readLyrics(path).then((sidecar) => {
      if (!cancelled) setLyricsAvailable(sidecarHasLyrics(sidecar));
    });
    return () => {
      cancelled = true;
    };
  }, [playingPath]);

  const handleToggleExpand = useCallback(() => {
    setPlayerExpanded((prev) => {
      if (prev) setLyricsOpen(false);
      return !prev;
    });
  }, []);

  const handleToggleLyrics = useCallback(() => {
    setLyricsOpen((prev) => {
      const next = !prev;
      if (next) setPlayerExpanded(true);
      return next;
    });
  }, []);

  return {
    playerExpanded,
    setPlayerExpanded,
    lyricsOpen,
    setLyricsOpen,
    lyricsAvailable,
    setLyricsAvailable,
    expandedMenu,
    setExpandedMenu,
    handleToggleExpand,
    handleToggleLyrics,
  };
}

export function useHeroSkipDir(playerExpanded: boolean, heroTrackKey: string): IslandSkipDir {
  const heroSkipDirRef = useRef<IslandSkipDir>(1);
  const heroTrackKeyRef = useRef(heroTrackKey);
  if (!playerExpanded) {
    heroTrackKeyRef.current = heroTrackKey;
  } else if (heroTrackKey !== heroTrackKeyRef.current) {
    if (heroTrackKeyRef.current !== "") {
      heroSkipDirRef.current = takeIslandSkipDirForHero();
    }
    heroTrackKeyRef.current = heroTrackKey;
  }
  return heroSkipDirRef.current;
}
