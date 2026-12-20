import { useCallback, useEffect, useRef, useState } from "react";
import { stopMusicMiniForMainClaim } from "@/lib/mainPlaybackClaim";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { readPlaybackSpeed, writePlaybackSpeed } from "@/playbackSpeedStorage";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { MediaFile } from "@/types";
import { hasMusicNextTrack, hasMusicPrevTrack } from "./musicAdvanceQueue";
import { primaryArtist } from "./musicArtist";
import { musicTrackIdentityKey } from "./musicShelfDedup";
import { readMusicCrossfadeSec, writeMusicCrossfadeSec } from "./musicCrossfadeStorage";
import { useCrossfadeRefs } from "./playback/crossfadeRefs";
import { useCrossfadeCommit } from "./playback/useCrossfadeCommit";
import { useCrossfadeRamp } from "./playback/useCrossfadeRamp";
import { useMusicAudioSource } from "./playback/useMusicAudioSource";
import { useMusicChapters } from "./playback/useMusicChapters";
import { useMusicEndless } from "./playback/useMusicEndless";
import { useMusicMediaEvents } from "./playback/useMusicMediaEvents";
import { useMusicOutput } from "./playback/useMusicOutput";
import { useMusicPlaylistState } from "./playback/useMusicPlaylistState";
import { useMusicQueueNav } from "./playback/useMusicQueueNav";
import { useMusicScrub } from "./playback/useMusicScrub";
import { useMusicTransport } from "./playback/useMusicTransport";
import { usePeekNextForCrossfade } from "./playback/usePeekNextForCrossfade";

type PlaybackState = {
  paused: boolean;
  currentTime: number;
  duration: number;
  playbackSpeed: number;
  setPlaybackSpeed: (speed: number) => void;
  togglePlay: () => void;
  seek: (seconds: number) => void;
  skipBySeconds: (delta: number) => void;
  beginScrub: () => void;
  releaseScrub: (seconds: number) => void;
  skipPrev: () => void;
  skipNext: () => void;
  jumpPrevChapter: () => void;
  jumpNextChapter: () => void;
  hasPrevInQueue: boolean;
  hasNextInQueue: boolean;
  hasChapters: boolean;
  isDraggingRef: React.MutableRefObject<boolean>;
  effectivePlaylist: MediaFile[];
  playlistIndex: number;
  manualQueue: string[];
  playingFromManualQueue: boolean;
  audioEl: HTMLAudioElement | null;
  crossfadeSec: number;
  setCrossfadeSec: (sec: number) => void;
};

export function useMusicPlayback(
  audioARef: React.RefObject<HTMLAudioElement | null>,
  audioBRef: React.RefObject<HTMLAudioElement | null>,
  mediaEpoch = 0,
): PlaybackState {
  const playingFile = useRuforgeStore((s) => s.playingFile);
  const folderAudioPlaylist = useRuforgeStore((s) => s.folderAudioPlaylist);
  const volume = useRuforgeStore((s) => s.volume);
  const isMuted = useRuforgeStore((s) => s.isMuted);
  const loopMode = useRuforgeStore((s) => s.loopMode);
  const manualQueue = useRuforgeStore((s) => s.manualQueue);
  const playingFromManualQueue = useRuforgeStore((s) => s.playingFromManualQueue);
  const manualQueueContextIndex = useRuforgeStore((s) => s.manualQueueContextIndex);
  const navMode = useRuforgeStore((s) => s.navMode);
  const musicLikedKeys = useRuforgeStore((s) => s.musicLikedKeys);
  const musicEndlessExtended = useRuforgeStore((s) => s.musicEndlessExtended);
  const musicEndlessFromIndex = useRuforgeStore((s) => s.musicEndlessFromIndex);

  const [paused, setPaused] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackSpeed, setPlaybackSpeedState] = useState(() => readPlaybackSpeed());
  const [primaryIsA, setPrimaryIsA] = useState(true);
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);
  const [crossfadeSec, setCrossfadeSecState] = useState(() => readMusicCrossfadeSec());

  const cf = useCrossfadeRefs();
  const { primaryIsARef, phaseRef, generationRef, primaryGainRef, outgoingElRef, secondaryGainRef } = cf;
  primaryIsARef.current = primaryIsA;
  const lastPlaybackPersistRef = useRef(0);
  const sessionRecentKeysRef = useRef<string[]>([]);

  const loopModeRef = useRef(loopMode);
  loopModeRef.current = loopMode;
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const crossfadeSecRef = useRef(crossfadeSec);
  crossfadeSecRef.current = crossfadeSec;
  const playbackSpeedRef = useRef(playbackSpeed);
  playbackSpeedRef.current = playbackSpeed;
  const playingFileRef = useRef(playingFile);
  playingFileRef.current = playingFile;
  const musicLikedKeysRef = useRef(musicLikedKeys);
  musicLikedKeysRef.current = musicLikedKeys;

  const getPrimary = useCallback((): HTMLAudioElement | null => {
    return primaryIsARef.current ? audioARef.current : audioBRef.current;
  }, [primaryIsARef, audioARef, audioBRef]);

  const getSecondary = useCallback((): HTMLAudioElement | null => {
    return primaryIsARef.current ? audioBRef.current : audioARef.current;
  }, [primaryIsARef, audioARef, audioBRef]);

  const { applyElOutput, applyPrimaryOutput, rampPrimaryVolume, cancelVolumeRamp } =
    useMusicOutput(getPrimary, volumeRef, isMutedRef, primaryGainRef);

  const { stopRampLoop, abortCrossfade, startRampLoop } = useCrossfadeRamp({
    refs: cf,
    getPrimary,
    getSecondary,
    applyElOutput,
    applyPrimaryOutput,
  });

  const setCrossfadeSec = useCallback(
    (sec: number) => {
      writeMusicCrossfadeSec(sec);
      const next = readMusicCrossfadeSec();
      setCrossfadeSecState(next);
      crossfadeSecRef.current = next;
      if (next <= 0) abortCrossfade("crossfade-off");
    },
    [abortCrossfade],
  );

  const pushSessionRecent = useCallback((file: MediaFile) => {
    const key = musicTrackIdentityKey(file, primaryArtist);
    const next = [...sessionRecentKeysRef.current.filter((k) => k !== key), key];
    sessionRecentKeysRef.current = next.slice(-12);
  }, []);

  const { libraryAudio, effectivePlaylist, playlistIndex, advanceLoopOpts } =
    useMusicPlaylistState();

  const setPlaybackSpeed = useCallback((speed: number) => {
    writePlaybackSpeed(speed);
    setPlaybackSpeedState(speed);
  }, []);

  const syncAudioElState = useCallback(() => {
    const el = getPrimary();
    setAudioEl(el);
  }, [getPrimary]);

  useEffect(() => {
    syncAudioElState();
  }, [primaryIsA, syncAudioElState]);

  useEffect(() => {
    try {
      if (getCurrentWindow().label === "main") {
        stopMusicMiniForMainClaim();
      }
    } catch {}
  }, []);

  const peekNextForCrossfade = usePeekNextForCrossfade({
    generationRef,
    sessionRecentKeysRef,
    playingFileRef,
    loopModeRef,
    musicLikedKeysRef,
    navMode,
    libraryAudio,
    folderAudioPlaylist,
    effectivePlaylist,
    playlistIndex,
    manualQueue,
    playingFromManualQueue,
    manualQueueContextIndex,
    musicEndlessExtended,
    musicEndlessFromIndex,
    advanceLoopOpts,
  });

  const { commitCrossfade, armOrTickCrossfade } = useCrossfadeCommit({
    refs: cf,
    getPrimary,
    getSecondary,
    applyElOutput,
    abortCrossfade,
    startRampLoop,
    pushSessionRecent,
    peekNextForCrossfade,
    setPrimaryIsA,
    setAudioEl,
    setCurrentTime,
    setDuration,
    playingFileRef,
    loopModeRef,
    crossfadeSecRef,
    playbackSpeedRef,
    musicLikedKeysRef,
  });

  const { tryApplyPendingResume } = useMusicAudioSource({
    refs: cf,
    getPrimary,
    getSecondary,
    abortCrossfade,
    applyElOutput,
    applyPrimaryOutput,
    peekNextForCrossfade,
    pushSessionRecent,
    setPaused,
    setCurrentTime,
    setDuration,
    setAudioEl,
    lastPlaybackPersistRef,
    playbackSpeed,
    mediaEpoch,
  });

  useEffect(() => {
    syncAudioElState();
  }, [mediaEpoch, syncAudioElState]);

  useEffect(() => {
    if (phaseRef.current === "overlapping") {
      applyPrimaryOutput();
      applyElOutput(outgoingElRef.current, secondaryGainRef.current);
    } else {
      rampPrimaryVolume();
    }
  }, [volume, isMuted, applyPrimaryOutput, applyElOutput, rampPrimaryVolume, phaseRef, outgoingElRef, secondaryGainRef]);

  useEffect(() => {
    const el = getPrimary();
    if (!el) return;
    el.loop = loopMode === "one";
    if (loopMode === "one") abortCrossfade("loop-one");
  }, [loopMode, getPrimary, abortCrossfade]);

  useEffect(() => {
    const el = getPrimary();
    if (!el) return;
    el.playbackRate = playbackSpeed;
    const sec = getSecondary();
    if (sec && phaseRef.current !== "idle") sec.playbackRate = playbackSpeed;
  }, [playbackSpeed, getPrimary, getSecondary, phaseRef]);

  const { isDraggingRef, scrubGenerationRef, beginScrub, releaseScrub } = useMusicScrub(
    getPrimary,
    phaseRef,
    abortCrossfade,
    duration,
    setCurrentTime,
  );

  const { togglePlay, seek, skipBySeconds } = useMusicTransport({
    refs: cf,
    getPrimary,
    abortCrossfade,
    applyPrimaryOutput,
    startRampLoop,
    stopRampLoop,
    isDraggingRef,
    scrubGenerationRef,
    duration,
    setCurrentTime,
    setPaused,
  });

  const { hasChapters, jumpPrevChapter, jumpNextChapter } = useMusicChapters(
    duration,
    currentTime,
    seek,
  );

  const { trySmartEndlessNext } = useMusicEndless({
    effectivePlaylist,
    playlistIndex,
    libraryAudio,
    sessionRecentKeysRef,
  });

  const { skipPrev, skipNext, handleEnded } = useMusicQueueNav({
    refs: cf,
    getPrimary,
    getSecondary,
    abortCrossfade,
    commitCrossfade,
    trySmartEndlessNext,
    isDraggingRef,
    effectivePlaylist,
    playlistIndex,
    advanceLoopOpts,
    setCurrentTime,
    setPaused,
  });

  useMusicMediaEvents({
    refs: cf,
    getPrimary,
    handleEnded,
    armOrTickCrossfade,
    tryApplyPendingResume,
    isDraggingRef,
    lastPlaybackPersistRef,
    playingFileRef,
    playbackSpeedRef,
    primaryIsA,
    playingPath: playingFile?.path,
    setCurrentTime,
    setDuration,
    setPaused,
    stopRampLoop,
    cancelVolumeRamp,
  });

  return {
    paused,
    currentTime,
    duration,
    playbackSpeed,
    setPlaybackSpeed,
    togglePlay,
    seek,
    skipBySeconds,
    beginScrub,
    releaseScrub,
    skipPrev,
    skipNext,
    jumpPrevChapter,
    jumpNextChapter,
    hasPrevInQueue: hasMusicPrevTrack(
      { manualQueue, effectivePlaylist, playlistIndex, playingFromManualQueue, manualQueueContextIndex },
      currentTime,
      advanceLoopOpts,
    ),
    hasNextInQueue: hasMusicNextTrack(
      { manualQueue, effectivePlaylist, playlistIndex, playingFromManualQueue, manualQueueContextIndex },
      advanceLoopOpts,
    ),
    hasChapters,
    isDraggingRef,
    effectivePlaylist,
    playlistIndex,
    manualQueue,
    playingFromManualQueue,
    audioEl,
    crossfadeSec,
    setCrossfadeSec,
  };
}
