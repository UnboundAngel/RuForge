import { useCallback, useEffect, useMemo, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { useClockSelector } from "../playbackClock";
import { isSaved } from "../offlineStore";
import { fetchMediaUrl } from "../api";
import { playsHere } from "../playback";
import type { CompanionItem } from "../types";
import type { useFlash } from "../queueAdd";
import type { usePlayback } from "./usePlayback";

type Playback = ReturnType<typeof usePlayback>;

type Options = {
  flash: ReturnType<typeof useFlash>[1];
  offlineModeRef: MutableRefObject<boolean>;
  setTrackDir: Dispatch<SetStateAction<number>>;
  playback: Pick<Playback, "activeId" | "playlist" | "getMediaElement" | "playItem">;
};

export function usePlaylistNav({ flash, offlineModeRef, setTrackDir, playback }: Options) {
  const { activeId, playlist, getMediaElement, playItem } = playback;
  const playlistIndex = playlist.findIndex((i) => i.id === activeId);
  const hasNext = playlistIndex >= 0 && playlistIndex < playlist.length - 1;
  const pastIntro = useClockSelector((t) => t > 3);
  const hasPrev = playlistIndex > 0 || pastIntro;
  const upNext = useMemo(
    () => (playlistIndex >= 0 ? playlist.slice(playlistIndex + 1, playlistIndex + 31) : []),
    [playlist, playlistIndex],
  );

  // Waits so the token calls don't compete with the current item's first bytes.
  useEffect(() => {
    if (playlistIndex < 0) return;
    const id = window.setTimeout(() => {
      for (const near of [playlist[playlistIndex + 1], playlist[playlistIndex - 1]]) {
        if (near && playsHere(near)) void fetchMediaUrl(near.id);
      }
    }, 700);
    return () => window.clearTimeout(id);
  }, [playlist, playlistIndex]);

  const skipNext = useCallback(() => {
    if (!hasNext) return;
    let at = playlistIndex + 1;
    if (offlineModeRef.current) {
      while (at < playlist.length && !isSaved(playlist[at]!.id)) at++;
      if (at >= playlist.length) {
        flash("No more saved songs in this list.");
        return;
      }
      if (at > playlistIndex + 1) flash(`Skipped ${at - playlistIndex - 1} not saved.`);
    }
    setTrackDir(1);
    void playItem(playlist[at]!, playlist);
  }, [flash, hasNext, playItem, playlist, playlistIndex, offlineModeRef, setTrackDir]);

  const skipPrev = useCallback(() => {
    const el = getMediaElement();
    if (el && (el.currentTime > 3 || playlistIndex <= 0)) {
      el.currentTime = 0;
      return;
    }
    if (playlistIndex > 0) {
      setTrackDir(-1);
      void playItem(playlist[playlistIndex - 1]!, playlist);
    }
  }, [getMediaElement, playItem, playlist, playlistIndex, setTrackDir]);

  const skipNextRef = useRef(skipNext);
  const skipPrevRef = useRef(skipPrev);
  useEffect(() => { skipNextRef.current = skipNext; }, [skipNext]);
  useEffect(() => { skipPrevRef.current = skipPrev; }, [skipPrev]);

  return { hasNext, hasPrev, upNext, skipNext, skipPrev, skipNextRef, skipPrevRef };
}
