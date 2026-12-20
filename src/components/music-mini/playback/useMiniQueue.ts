import { useCallback, useMemo, useRef, useState } from "react";
import {
  musicAdvanceLoopOpts,
  type MusicAdvanceState,
} from "@/components/music/musicAdvanceQueue";
import type { LoopMode } from "@/playbackLoopStorage";
import type { MediaFile } from "@/types";

/** Queue, endless and liked-key state mirrored from the main window's handoff. */
export function useMiniQueue(loopMode: LoopMode) {
  const [effectivePlaylist, setEffectivePlaylist] = useState<MediaFile[]>([]);
  const [playlistIndex, setPlaylistIndex] = useState(0);
  const [manualQueue, setManualQueue] = useState<string[]>([]);
  const [playingFromManualQueue, setPlayingFromManualQueue] = useState(false);
  const [manualQueueContextIndex, setManualQueueContextIndex] = useState<number | null>(null);
  const [libraryAudio, setLibraryAudio] = useState<MediaFile[]>([]);
  const [musicEndlessExtended, setMusicEndlessExtended] = useState(false);
  const [musicEndlessFromIndex, setMusicEndlessFromIndex] = useState<number | null>(null);
  const [musicLikedKeys, setMusicLikedKeys] = useState<string[]>([]);
  const sessionRecentKeysRef = useRef<string[]>([]);

  const advanceLoopOpts = useMemo(
    () => musicAdvanceLoopOpts(loopMode, effectivePlaylist.length, musicEndlessFromIndex),
    [loopMode, effectivePlaylist.length, musicEndlessFromIndex],
  );

  const advanceState: MusicAdvanceState = {
    manualQueue,
    effectivePlaylist,
    playlistIndex,
    playingFromManualQueue,
    manualQueueContextIndex,
  };

  const resolveFromPlaylist = useCallback(
    (path: string): MediaFile | null => effectivePlaylist.find((f) => f.path === path) ?? null,
    [effectivePlaylist],
  );

  return {
    effectivePlaylist,
    setEffectivePlaylist,
    playlistIndex,
    setPlaylistIndex,
    manualQueue,
    setManualQueue,
    playingFromManualQueue,
    setPlayingFromManualQueue,
    manualQueueContextIndex,
    setManualQueueContextIndex,
    libraryAudio,
    setLibraryAudio,
    musicEndlessExtended,
    setMusicEndlessExtended,
    musicEndlessFromIndex,
    setMusicEndlessFromIndex,
    musicLikedKeys,
    setMusicLikedKeys,
    sessionRecentKeysRef,
    advanceLoopOpts,
    advanceState,
    resolveFromPlaylist,
  };
}

export type MiniQueue = ReturnType<typeof useMiniQueue>;
