import { useEffect } from "react";
import { resolveMusicNextTrack, type MusicAdvanceState } from "@/components/music/musicAdvanceQueue";
import { resolveMusicEndlessNext } from "@/components/music/musicEndlessNext";
import { primaryArtist } from "@/components/music/musicArtist";
import { musicTrackIdentityKey } from "@/components/music/musicShelfDedup";
import type { LoopMode } from "@/playbackLoopStorage";
import type { MediaFile } from "@/types";
import {
  endListenSession,
  flushListenSessionAccum,
  onListenTimeUpdateTick,
  pauseListenAccumulator,
  setPendingListenEndReason,
} from "@/lib/musicListenSession";
import type { MiniLoadFile } from "./miniPlaybackHelpers";
import type { MiniQueue } from "./useMiniQueue";

type Params = {
  q: MiniQueue;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  playingFile: MediaFile | null;
  loopMode: LoopMode;
  loadFile: MiniLoadFile;
  setCurrentTime: (t: number) => void;
  setDuration: (d: number) => void;
  setPaused: (v: boolean) => void;
};

/** Mirrors the audio element into state and advances the queue when a track ends. */
export function useMiniMediaEvents({
  q,
  audioRef,
  playingFile,
  loopMode,
  loadFile,
  setCurrentTime,
  setDuration,
  setPaused,
}: Params) {
  const {
    effectivePlaylist,
    playlistIndex,
    manualQueue,
    playingFromManualQueue,
    manualQueueContextIndex,
    libraryAudio,
    musicEndlessExtended,
    musicEndlessFromIndex,
    musicLikedKeys,
    sessionRecentKeysRef,
    advanceLoopOpts,
    resolveFromPlaylist,
    setEffectivePlaylist,
    setPlaylistIndex,
    setManualQueue,
    setPlayingFromManualQueue,
    setManualQueueContextIndex,
    setMusicEndlessExtended,
    setMusicEndlessFromIndex,
  } = q;

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !playingFile) return;

    const onTime = () => {
      setCurrentTime(el.currentTime);
      if (!el.paused && playingFile) {
        void onListenTimeUpdateTick();
      } else {
        pauseListenAccumulator();
      }
    };
    const onMeta = () => setDuration(el.duration || 0);
    const onPlay = () => setPaused(false);
    const onPause = () => setPaused(true);
    const onEnded = () => {
      void (async () => {
        if (loopMode === "one" || !playingFile) return;
        await flushListenSessionAccum(true);
        const state: MusicAdvanceState = {
          manualQueue,
          effectivePlaylist,
          playlistIndex,
          playingFromManualQueue,
          manualQueueContextIndex,
        };
        const result = resolveMusicNextTrack(state, resolveFromPlaylist, advanceLoopOpts);
        if (result) {
          await endListenSession("completed");
          setManualQueue(result.manualQueueAfter);
          setPlayingFromManualQueue(result.playingFromManualQueue);
          setManualQueueContextIndex(result.manualQueueContextIndex);
          const nextIdx = result.playingFromManualQueue
            ? playlistIndex
            : effectivePlaylist.findIndex((f) => f.path === result.file.path);
          if (!result.playingFromManualQueue && nextIdx >= 0) setPlaylistIndex(nextIdx);
          setPendingListenEndReason("manual_switch");
          const key = musicTrackIdentityKey(result.file, primaryArtist);
          sessionRecentKeysRef.current = [
            ...sessionRecentKeysRef.current.filter((k) => k !== key),
            key,
          ].slice(-12);
          loadFile(result.file, 0, false, el.playbackRate, "next", {
            playingFromManualQueue: result.playingFromManualQueue,
            manualQueue: result.manualQueueAfter,
            manualQueueContextIndex: result.manualQueueContextIndex,
            playlistIndex: nextIdx >= 0 ? nextIdx : playlistIndex,
          });
          return;
        }

        if (loopMode === "all") {
          setPlayingFromManualQueue(false);
          setManualQueue([]);
          setManualQueueContextIndex(null);
          setPaused(true);
          return;
        }
        await endListenSession("wall_endless_pick");
        const endless = resolveMusicEndlessNext({
          libraryAudio,
          folderAudioPlaylist: effectivePlaylist,
          current: playingFile,
          endlessExtended: musicEndlessExtended,
          endlessFromIndex: musicEndlessFromIndex,
          effectivePlaylist,
          likedKeys: musicLikedKeys,
          sessionRecentKeys: sessionRecentKeysRef.current,
        });
        if (!endless) {
          setPlayingFromManualQueue(false);
          setManualQueue([]);
          setManualQueueContextIndex(null);
          setPaused(true);
          return;
        }

        setEffectivePlaylist(endless.folderAudioPlaylistAfter);
        setMusicEndlessExtended(true);
        setMusicEndlessFromIndex((prev) => prev ?? endless.endlessFromIndex);
        setPlayingFromManualQueue(false);
        setManualQueue([]);
        setManualQueueContextIndex(null);
        const endlessIdx = endless.folderAudioPlaylistAfter.findIndex(
          (f) => f.path === endless.next.path,
        );
        setPlaylistIndex(endlessIdx >= 0 ? endlessIdx : 0);
        const key = musicTrackIdentityKey(endless.next, primaryArtist);
        sessionRecentKeysRef.current = [
          ...sessionRecentKeysRef.current.filter((k) => k !== key),
          key,
        ].slice(-12);
        setPendingListenEndReason("manual_switch");
        loadFile(endless.next, 0, false, el.playbackRate, "next", {
          playingFromManualQueue: false,
          manualQueue: [],
          manualQueueContextIndex: null,
          playlistIndex: endlessIdx >= 0 ? endlessIdx : 0,
        });
      })();
    };

    el.addEventListener("timeupdate", onTime);
    el.addEventListener("loadedmetadata", onMeta);
    el.addEventListener("durationchange", onMeta);
    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    el.addEventListener("ended", onEnded);
    return () => {
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("loadedmetadata", onMeta);
      el.removeEventListener("durationchange", onMeta);
      el.removeEventListener("play", onPlay);
      el.removeEventListener("pause", onPause);
      el.removeEventListener("ended", onEnded);
    };
  }, [
    playingFile,
    effectivePlaylist,
    playlistIndex,
    manualQueue,
    playingFromManualQueue,
    manualQueueContextIndex,
    libraryAudio,
    musicEndlessExtended,
    musicEndlessFromIndex,
    musicLikedKeys,
    loopMode,
    advanceLoopOpts,
    loadFile,
    resolveFromPlaylist,
    audioRef,
    sessionRecentKeysRef,
    setCurrentTime,
    setDuration,
    setPaused,
    setEffectivePlaylist,
    setPlaylistIndex,
    setManualQueue,
    setPlayingFromManualQueue,
    setManualQueueContextIndex,
    setMusicEndlessExtended,
    setMusicEndlessFromIndex,
  ]);
}
