import { useCallback, useEffect, useRef, useState } from "react";
import { mediaSrc } from "@/lib/mediaSrc";
import { applyMediaOutputState } from "@/applyMediaOutputState";
import type { MediaFile } from "@/types";
import { useActivityHandoffSync } from "@/hooks/useActivityHandoffSync";
import { writePlaybackPos } from "@/playbackStorage";
import {
  cycleLoopMode,
  writeLoopModeForPath,
  type LoopMode,
} from "@/playbackLoopStorage";
import { writePlayerLoopModeToLs } from "@/store/types";
import { hasMusicNextTrack, hasMusicPrevTrack } from "@/components/music/musicAdvanceQueue";
import {
  buildShuffledQueueFromBase,
  readMusicShuffleOnFromLs,
  restoreQueueFromBase,
  writeMusicShuffleOnToLs,
} from "@/components/music/musicShuffleQueue";
import { beginListenSession, endListenSession, takePendingListenEndReason } from "@/lib/musicListenSession";
import {
  beginAtTime,
  readStoredVolume,
  writeStoredVolume,
  type MiniAdvanceTarget,
  type TrackDirection,
} from "./playback/miniPlaybackHelpers";
import { useMiniCoverLayers } from "./playback/useMiniCoverLayers";
import { useMiniEndless } from "./playback/useMiniEndless";
import { useMiniHandoff } from "./playback/useMiniHandoff";
import { useMiniMediaEvents } from "./playback/useMiniMediaEvents";
import { useMiniQueue } from "./playback/useMiniQueue";
import { useMiniSkip } from "./playback/useMiniSkip";

export function useMusicMiniPlayback() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playingFile, setPlayingFile] = useState<MediaFile | null>(null);
  useActivityHandoffSync("music-mini", audioRef, playingFile);
  const [paused, setPaused] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [loopMode, setLoopMode] = useState<LoopMode>("off");
  const [shuffled, setShuffled] = useState(readMusicShuffleOnFromLs);
  const [shuffleBase, setShuffleBase] = useState<MediaFile[]>([]);
  const [direction, setDirection] = useState<TrackDirection>(null);
  const [volume, setVolume] = useState(readStoredVolume);
  const [muted, setMuted] = useState(false);
  const loadedPathRef = useRef<string | null>(null);

  const q = useMiniQueue(loopMode);
  const {
    effectivePlaylist,
    manualQueue,
    playingFromManualQueue,
    manualQueueContextIndex,
    musicLikedKeys,
    advanceLoopOpts,
    advanceState,
    setEffectivePlaylist,
    setPlaylistIndex,
    setManualQueue,
    setPlayingFromManualQueue,
    setManualQueueContextIndex,
  } = q;
  const { layers, pushLayer, clearLayers } = useMiniCoverLayers();

  const loadFile = useCallback(
    (
      file: MediaFile,
      startTime: number,
      shouldPause: boolean,
      playbackSpeed: number,
      dir: TrackDirection,
      advance?: MiniAdvanceTarget,
    ) => {
      const el = audioRef.current;
      if (!el) return;
      setDirection(dir);
      setPlayingFile(file);
      if (advance) {
        setPlayingFromManualQueue(advance.playingFromManualQueue);
        setManualQueue(advance.manualQueue);
        setManualQueueContextIndex(advance.manualQueueContextIndex);
        setPlaylistIndex(advance.playlistIndex);
      }
      pushLayer(file, dir);

      const path = file.path;
      const needsLoad = loadedPathRef.current !== path;
      if (needsLoad) {
        el.pause();
        el.src = mediaSrc(path);
        el.load();
        loadedPathRef.current = path;
        setCurrentTime(0);
        setDuration(0);
        void (async () => {
          await endListenSession(takePendingListenEndReason());
          await beginListenSession(file, "music_mini");
        })();
      }
      el.playbackRate = playbackSpeed;
      applyMediaOutputState(el, volume, muted);
      el.loop = loopMode === "one";

      const applyStart = () => {
        setDuration(el.duration || 0);
        beginAtTime(el, startTime, shouldPause, (isPaused) => {
          setCurrentTime(el.currentTime);
          setPaused(isPaused);
        });
      };

      if (el.readyState >= 1) applyStart();
      else el.addEventListener("loadedmetadata", applyStart, { once: true });
    },
    [
      volume,
      muted,
      loopMode,
      pushLayer,
      setManualQueue,
      setManualQueueContextIndex,
      setPlayingFromManualQueue,
      setPlaylistIndex,
    ],
  );

  useMiniHandoff({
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
  });

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    applyMediaOutputState(el, volume, muted);
    writeStoredVolume(volume);
  }, [volume, muted]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.loop = loopMode === "one";
  }, [loopMode]);

  useMiniEndless(q, playingFile, loopMode);

  useMiniMediaEvents({
    q,
    audioRef,
    playingFile,
    loopMode,
    loadFile,
    setCurrentTime,
    setDuration,
    setPaused,
  });

  const togglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) void el.play().catch(() => {});
    else el.pause();
  }, []);

  const seekPct = useCallback((pct: number) => {
    const el = audioRef.current;
    if (!el || !el.duration) return;
    const t = Math.max(0, Math.min(el.duration, pct * el.duration));
    el.currentTime = t;
    setCurrentTime(t);
  }, []);

  const { skipNext, skipPrev } = useMiniSkip(q, audioRef, loadFile, setCurrentTime);

  const toggleLoop = useCallback(() => {
    setLoopMode((prev) => {
      const next = cycleLoopMode(prev);
      if (next !== "one") writePlayerLoopModeToLs(next);
      if (playingFile) writeLoopModeForPath(playingFile.path, next);
      return next;
    });
  }, [playingFile]);

  const toggleShuffle = useCallback(() => {
    setShuffled((prev) => {
      const next = !prev;
      writeMusicShuffleOnToLs(next);
      if (!playingFile) return next;

      if (!next) {
        const restored = restoreQueueFromBase(
          shuffleBase.length > 0 ? shuffleBase : effectivePlaylist,
          playingFile,
        );
        if (restored) {
          setEffectivePlaylist(restored);
          const idx = restored.findIndex((f) => f.path === playingFile.path);
          if (idx >= 0) setPlaylistIndex(idx);
        }
        return next;
      }

      const base = shuffleBase.length > 0 ? shuffleBase : effectivePlaylist;
      setShuffleBase(base);
      if (base.length > 1) {
        const queue = buildShuffledQueueFromBase({
          base,
          current: playingFile,
          likedKeys: musicLikedKeys,
        });
        setEffectivePlaylist(queue);
        setPlaylistIndex(0);
      }
      return next;
    });
  }, [
    playingFile,
    shuffleBase,
    effectivePlaylist,
    musicLikedKeys,
    setEffectivePlaylist,
    setPlaylistIndex,
  ]);

  const persistPosition = useCallback(() => {
    const el = audioRef.current;
    if (el && playingFile && !el.paused) {
      writePlaybackPos(playingFile.path, el.currentTime, el.duration || duration);
    }
  }, [playingFile, duration]);

  return {
    audioRef,
    playingFile,
    paused,
    currentTime,
    duration,
    loopMode,
    shuffled,
    direction,
    layers,
    volume,
    muted,
    manualQueue,
    playingFromManualQueue,
    manualQueueContextIndex,
    hasPrev: hasMusicPrevTrack(advanceState, currentTime, advanceLoopOpts),
    hasNext: hasMusicNextTrack(advanceState, advanceLoopOpts),
    togglePlay,
    seekPct,
    skipNext,
    skipPrev,
    toggleLoop,
    toggleShuffle,
    persistPosition,
  };
}
