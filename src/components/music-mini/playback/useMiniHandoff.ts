import { useCallback, useEffect } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import type { MediaFile } from "@/types";
import { isLocalAbsoluteMediaPath, isLocalMediaFilePayload } from "@/lib/trustedMediaPath";
import type { PlayInMusicMiniPayload } from "@/playerHandoff";
import { loopModeFromHandoff } from "@/playerHandoff";
import type { LoopMode } from "@/playbackLoopStorage";
import { primaryArtist } from "@/components/music/musicArtist";
import { musicTrackIdentityKey } from "@/components/music/musicShelfDedup";
import {
  readMusicShuffleOnFromLs,
  writeMusicShuffleOnToLs,
} from "@/components/music/musicShuffleQueue";
import { endListenSession, stageHandoffListenEventId } from "@/lib/musicListenSession";
import { writeStoredVolume, type MiniLoadFile } from "./miniPlaybackHelpers";
import type { MiniQueue } from "./useMiniQueue";

type Params = {
  q: MiniQueue;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  loadedPathRef: React.MutableRefObject<string | null>;
  loadFile: MiniLoadFile;
  clearLayers: () => void;
  setPlayingFile: (f: MediaFile | null) => void;
  setPaused: (v: boolean) => void;
  setCurrentTime: (t: number) => void;
  setDuration: (d: number) => void;
  setLoopMode: (m: LoopMode) => void;
  setShuffleBase: (b: MediaFile[]) => void;
  setShuffled: (v: boolean) => void;
  setVolume: (v: number) => void;
  setMuted: (v: boolean) => void;
};

/** Applies play and stop handoffs sent from the main window. */
export function useMiniHandoff({
  q,
  audioRef,
  loadedPathRef,
  loadFile,
  clearLayers,
  setPlayingFile,
  setPaused,
  setCurrentTime,
  setDuration,
  setLoopMode,
  setShuffleBase,
  setShuffled,
  setVolume,
  setMuted,
}: Params) {
  const {
    setEffectivePlaylist,
    setPlaylistIndex,
    setManualQueue,
    setPlayingFromManualQueue,
    setManualQueueContextIndex,
    setLibraryAudio,
    setMusicEndlessExtended,
    setMusicEndlessFromIndex,
    setMusicLikedKeys,
    sessionRecentKeysRef,
  } = q;

  const applyHandoff = useCallback(
    (payload: PlayInMusicMiniPayload) => {
      const snapshot = payload.queueSnapshot?.length ? payload.queueSnapshot : [payload.file];
      const idx =
        payload.queueIndex !== undefined && payload.queueIndex >= 0
          ? payload.queueIndex
          : snapshot.findIndex((f) => f.path === payload.file.path);
      setEffectivePlaylist(snapshot);
      setPlaylistIndex(idx >= 0 ? idx : 0);
      setManualQueue(payload.manualQueue ?? []);
      setPlayingFromManualQueue(payload.playingFromManualQueue ?? false);
      setManualQueueContextIndex(payload.manualQueueContextIndex ?? null);
      setLibraryAudio(payload.libraryAudio ?? snapshot);
      setMusicEndlessExtended(payload.musicEndlessExtended ?? false);
      setMusicEndlessFromIndex(payload.musicEndlessFromIndex ?? null);
      setMusicLikedKeys(payload.musicLikedKeys ?? []);
      sessionRecentKeysRef.current = [];
      setLoopMode(loopModeFromHandoff(payload));
      const base =
        payload.musicShuffleBasePlaylist?.length
          ? payload.musicShuffleBasePlaylist
          : snapshot;
      setShuffleBase(base);
      const shuffleOn =
        typeof payload.musicShuffleOn === "boolean"
          ? payload.musicShuffleOn
          : readMusicShuffleOnFromLs();
      setShuffled(shuffleOn);
      writeMusicShuffleOnToLs(shuffleOn);
      if (typeof payload.volume === "number") {
        setVolume(payload.volume);
        writeStoredVolume(payload.volume);
      }
      if (typeof payload.muted === "boolean") setMuted(payload.muted);
      if (payload.listenEventId) {
        stageHandoffListenEventId(payload.listenEventId);
      }
      const startKey = musicTrackIdentityKey(payload.file, primaryArtist);
      sessionRecentKeysRef.current = [startKey];
      loadFile(
        payload.file,
        payload.startTime,
        payload.paused ?? false,
        payload.playbackSpeed ?? 1,
        null,
      );
    },
    [
      loadFile,
      sessionRecentKeysRef,
      setEffectivePlaylist,
      setLibraryAudio,
      setLoopMode,
      setManualQueue,
      setManualQueueContextIndex,
      setMusicEndlessExtended,
      setMusicEndlessFromIndex,
      setMusicLikedKeys,
      setMuted,
      setPlayingFromManualQueue,
      setPlaylistIndex,
      setShuffleBase,
      setShuffled,
      setVolume,
    ],
  );

  useEffect(() => {
    void emit("music-mini-ready");
    const unlistenPlay = listen<PlayInMusicMiniPayload>("play-in-music-mini", (e) => {
      const p = e.payload;
      if (!isLocalMediaFilePayload(p?.file)) return;
      if (p.queueSnapshot != null && !(Array.isArray(p.queueSnapshot) && p.queueSnapshot.every(isLocalMediaFilePayload))) return;
      if (p.manualQueue != null && !(Array.isArray(p.manualQueue) && p.manualQueue.every(isLocalAbsoluteMediaPath))) return;
      applyHandoff(p);
    });
    const unlistenStop = listen("stop-music-mini-playback", () => {
      void (async () => {
        await endListenSession("abandoned_paused");
        const el = audioRef.current;
        if (el) {
          el.pause();
          el.removeAttribute("src");
          el.load();
        }
        loadedPathRef.current = null;
        setPlayingFile(null);
        clearLayers();
        setEffectivePlaylist([]);
        setPlaylistIndex(0);
        setManualQueue([]);
        setPlayingFromManualQueue(false);
        setManualQueueContextIndex(null);
        setPaused(true);
        setCurrentTime(0);
        setDuration(0);
      })();
    });
    return () => {
      void unlistenPlay.then((f) => f());
      void unlistenStop.then((f) => f());
    };
  }, [
    applyHandoff,
    audioRef,
    clearLayers,
    loadedPathRef,
    setCurrentTime,
    setDuration,
    setEffectivePlaylist,
    setManualQueue,
    setManualQueueContextIndex,
    setPaused,
    setPlayingFile,
    setPlayingFromManualQueue,
    setPlaylistIndex,
  ]);
}
