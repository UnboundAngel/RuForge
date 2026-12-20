import { useCallback, useRef } from "react";
import { findByPath } from "@/lib/mediaPathMatch";
import type { LoopMode } from "@/playbackLoopStorage";
import type { NavMode } from "@/store/ruforgeStore";
import type { MediaFile } from "@/types";
import { resolveMusicNextTrack, type MusicAdvanceLoopOpts } from "../musicAdvanceQueue";
import { resolveMusicEndlessNext } from "../musicEndlessNext";
import type { PendingCrossfade } from "../musicCrossfade";

type Params = {
  generationRef: React.MutableRefObject<number>;
  sessionRecentKeysRef: React.MutableRefObject<string[]>;
  playingFileRef: React.MutableRefObject<MediaFile | null>;
  loopModeRef: React.MutableRefObject<LoopMode>;
  musicLikedKeysRef: React.MutableRefObject<string[]>;
  navMode: NavMode;
  libraryAudio: MediaFile[];
  folderAudioPlaylist: MediaFile[];
  effectivePlaylist: MediaFile[];
  playlistIndex: number;
  manualQueue: string[];
  playingFromManualQueue: boolean;
  manualQueueContextIndex: number | null;
  musicEndlessExtended: boolean;
  musicEndlessFromIndex: number | null;
  advanceLoopOpts: MusicAdvanceLoopOpts;
};

/** Resolves the next track from live values, so it stays stable across renders. */
export function usePeekNextForCrossfade(p: Params) {
  const { generationRef, sessionRecentKeysRef, playingFileRef, loopModeRef, musicLikedKeysRef } = p;
  const navModeRef = useRef(p.navMode);
  navModeRef.current = p.navMode;
  const libraryAudioRef = useRef(p.libraryAudio);
  libraryAudioRef.current = p.libraryAudio;
  const folderAudioPlaylistRef = useRef(p.folderAudioPlaylist);
  folderAudioPlaylistRef.current = p.folderAudioPlaylist;
  const effectivePlaylistRef = useRef(p.effectivePlaylist);
  effectivePlaylistRef.current = p.effectivePlaylist;
  const playlistIndexRef = useRef(p.playlistIndex);
  playlistIndexRef.current = p.playlistIndex;
  const manualQueueRef = useRef(p.manualQueue);
  manualQueueRef.current = p.manualQueue;
  const playingFromManualQueueRef = useRef(p.playingFromManualQueue);
  playingFromManualQueueRef.current = p.playingFromManualQueue;
  const manualQueueContextIndexRef = useRef(p.manualQueueContextIndex);
  manualQueueContextIndexRef.current = p.manualQueueContextIndex;
  const musicEndlessExtendedRef = useRef(p.musicEndlessExtended);
  musicEndlessExtendedRef.current = p.musicEndlessExtended;
  const musicEndlessFromIndexRef = useRef(p.musicEndlessFromIndex);
  musicEndlessFromIndexRef.current = p.musicEndlessFromIndex;
  const advanceLoopOptsRef = useRef(p.advanceLoopOpts);
  advanceLoopOptsRef.current = p.advanceLoopOpts;

  return useCallback((): PendingCrossfade | null => {
    const current = playingFileRef.current;
    if (!current) return null;
    if (loopModeRef.current === "one") return null;

    const playlist = effectivePlaylistRef.current;
    const advanceState = {
      manualQueue: manualQueueRef.current,
      effectivePlaylist: playlist,
      playlistIndex: playlistIndexRef.current,
      playingFromManualQueue: playingFromManualQueueRef.current,
      manualQueueContextIndex: manualQueueContextIndexRef.current,
    };
    const resolveFromPlaylist = (path: string) => findByPath(playlist, path);
    const resolved = resolveMusicNextTrack(
      advanceState,
      resolveFromPlaylist,
      advanceLoopOptsRef.current,
    );
    if (resolved) {
      return {
        generation: generationRef.current,
        file: resolved.file,
        fadeSec: 0,
        fromResolve: resolved,
        fromEndless: null,
      };
    }

    if (loopModeRef.current === "all") return null;
    if (navModeRef.current !== "music") return null;

    const endless = resolveMusicEndlessNext({
      libraryAudio: libraryAudioRef.current,
      folderAudioPlaylist: folderAudioPlaylistRef.current,
      current,
      endlessExtended: musicEndlessExtendedRef.current,
      endlessFromIndex: musicEndlessFromIndexRef.current,
      effectivePlaylist: playlist,
      likedKeys: musicLikedKeysRef.current,
      sessionRecentKeys: sessionRecentKeysRef.current,
    });
    if (!endless) return null;
    return {
      generation: generationRef.current,
      file: endless.next,
      fadeSec: 0,
      fromResolve: null,
      fromEndless: {
        folderAudioPlaylistAfter: endless.folderAudioPlaylistAfter,
        endlessFromIndex: endless.endlessFromIndex,
      },
    };
  }, [generationRef, loopModeRef, musicLikedKeysRef, playingFileRef, sessionRecentKeysRef]);
}
