import { useCallback, useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { setClock } from "../playbackClock";
import { scheduleInstallIntro } from "../intro";
import { resumePosition } from "../playMemory";
import { offlineUrl } from "../offline";
import { readSidecar, recordProgress, writeSidecar } from "../sideData";
import { isSaved, isSaving, startSave } from "../offlineStore";
import { readSettings } from "../settings";
import { pushRecent } from "../history";
import { fetchMediaUrl, fetchSidecar, postProgress, readyMediaUrl } from "../api";
import { playsHere } from "../playback";
import { orderFrom, seekWhenReady, unloadMedia } from "../queueOrder";
import { readStoredLoop, readStoredSpeed } from "../playerPrefs";
import { itemMediaType, type CompanionItem, type MediaMode, type SponsorSegment } from "../types";

const PROGRESS_DEBOUNCE_MS = 8000;
const PROGRESS_HIDDEN_DEBOUNCE_MS = 30_000;

const NOT_SAVED_OFFLINE = "Not saved on this phone. Save it next time you're connected.";

/** Fresh from the PC when reachable (refreshing the saved copy), else the copy saved with the download. */
async function loadSidecar(id: string) {
  const fresh = await fetchSidecar(id);
  if (fresh && isSaved(id)) void writeSidecar(id, fresh);
  return fresh ?? (await readSidecar(id));
}

type Options = {
  offlineModeRef: MutableRefObject<boolean>;
  shuffleRef: MutableRefObject<boolean>;
  unshuffledRef: MutableRefObject<CompanionItem[] | null>;
  setPlayContext: Dispatch<SetStateAction<string>>;
  setRecentIds: Dispatch<SetStateAction<string[]>>;
  setPlayerOpen: Dispatch<SetStateAction<boolean>>;
};

export function usePlayback({ offlineModeRef, shuffleRef, unshuffledRef, setPlayContext, setRecentIds, setPlayerOpen }: Options) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeKind, setActiveKind] = useState<MediaMode>("audio");
  const [playlist, setPlaylist] = useState<CompanionItem[]>([]);
  const [paused, setPaused] = useState(true);
  const [buffering, setBuffering] = useState(false);
  const [duration, setDuration] = useState(0);
  const [sbSegments, setSbSegments] = useState<SponsorSegment[]>([]);
  const [spriteCount, setSpriteCount] = useState(0);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const progressFlushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const progressPending = useRef<{ positionSecs: number; durationSecs: number; playbackState: "playing" | "paused" | "ended" } | null>(null);
  const activeIdRef = useRef<string | null>(null);
  const activeKindRef = useRef<MediaMode>("audio");
  const playbackRequestRef = useRef(0);
  const retriedRef = useRef<string | null>(null);
  const localUrlRef = useRef<string | null>(null);

  useEffect(() => () => {
    if (progressFlushTimer.current) clearTimeout(progressFlushTimer.current);
  }, []);

  const flushProgress = useCallback(() => {
    const id = activeIdRef.current;
    const p = progressPending.current;
    if (!id || !p) return;
    progressPending.current = null;
    void recordProgress(id, p, true).then(() =>
      postProgress(id, p).then((ok) => (ok ? recordProgress(id, p, false) : undefined)),
    );
  }, []);

  // Hidden pages post rarely; going hidden or away sends what is pending so nothing is lost.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") flushProgress();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flushProgress);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flushProgress);
    };
  }, [flushProgress]);

  const scheduleProgressFlush = useCallback(
    (position: number, dur: number, state: "playing" | "paused" | "ended") => {
      progressPending.current = { positionSecs: position, durationSecs: dur, playbackState: state };
      if (progressFlushTimer.current) return;
      progressFlushTimer.current = setTimeout(() => {
        progressFlushTimer.current = null;
        flushProgress();
      }, document.hidden ? PROGRESS_HIDDEN_DEBOUNCE_MS : PROGRESS_DEBOUNCE_MS);
    },
    [flushProgress],
  );

  const getMediaElement = useCallback((): HTMLAudioElement | HTMLVideoElement | null => {
    return activeKindRef.current === "audio" ? audioRef.current : videoRef.current;
  }, []);

  /** `undefined` when a newer request took over or the failure is already shown. */
  const resolveStreamUrl = useCallback(async (item: CompanionItem, requestId: number) => {
    const offline = offlineModeRef.current;
    const remote = offline ? null : fetchMediaUrl(item.id);
    const local = await offlineUrl(item.id);
    if (requestId !== playbackRequestRef.current) {
      if (local) URL.revokeObjectURL(local);
      return undefined;
    }
    if (local) {
      localUrlRef.current = local;
      return local;
    }
    if (offline) {
      setPlaybackError(NOT_SAVED_OFFLINE);
      return undefined;
    }
    const url = await remote;
    return requestId === playbackRequestRef.current ? url : undefined;
  }, [offlineModeRef]);

  const startStream = useCallback(
    async (item: CompanionItem, requestId: number, resumeAt: Promise<number> | number) => {
      const kind = itemMediaType(item);
      const el = kind === "audio" ? audioRef.current : videoRef.current;
      if (!el) return;
      // A token already in hand starts in this task, which is what lets `ended` chain tracks with the phone locked.
      const ready = isSaved(item.id) || offlineModeRef.current ? null : readyMediaUrl(item.id);
      const url = ready ?? (await resolveStreamUrl(item, requestId));
      if (url === undefined) return;
      if (!url) {
        setBuffering(false);
        setPlaybackError("Couldn't start this one. Check that RuForge is still open on your PC.");
        return;
      }
      el.src = url;
      el.playbackRate = readStoredSpeed();
      el.loop = readStoredLoop();
      void Promise.resolve(resumeAt).then((at) => {
        if (requestId === playbackRequestRef.current && at > 0) seekWhenReady(el, at);
      });
      try {
        await el.play();
      } catch {
        if (requestId === playbackRequestRef.current) { setPaused(true); setBuffering(false); }
      }
    },
    [resolveStreamUrl, offlineModeRef],
  );

  const playItem = useCallback(
    async (item: CompanionItem, list: CompanionItem[], context?: string, prime = false) => {
      if (!playsHere(item)) return;
      if (offlineModeRef.current && !isSaved(item.id)) {
        setPlaybackError(NOT_SAVED_OFFLINE);
        return;
      }
      let nextPlaylist = list;
      if (context !== undefined) {
        setPlayContext(context);
        const { order, unshuffled } = orderFrom(item, list, shuffleRef.current);
        unshuffledRef.current = unshuffled;
        nextPlaylist = order;
      }
      const kind = itemMediaType(item);
      const currentEl = kind === "audio" ? audioRef.current : videoRef.current;
      if (activeIdRef.current === item.id && currentEl?.currentSrc) {
        setPlaylist(nextPlaylist);
        if (currentEl.paused) void currentEl.play().catch(() => setPaused(true));
        else setPlayerOpen(true);
        return;
      }

      const requestId = playbackRequestRef.current + 1;
      playbackRequestRef.current = requestId;
      flushProgress();
      // load() runs inside the tap so iOS lets the later async play() through.
      unloadMedia([audioRef.current, videoRef.current]);
      if (localUrlRef.current) {
        URL.revokeObjectURL(localUrlRef.current);
        localUrlRef.current = null;
      }

      activeIdRef.current = item.id;
      activeKindRef.current = kind;
      retriedRef.current = null;
      setPlaybackError(null);
      setClock(0);
      setDuration(0);
      setPaused(true);
      setBuffering(!prime);
      setSbSegments([]);
      setSpriteCount(0);
      setActiveId(item.id);
      setActiveKind(kind);
      setPlaylist(nextPlaylist);
      if (prime) return;
      setRecentIds(pushRecent(item.id));
      if (kind === "video") setPlayerOpen(true);

      const resumeAt = resumePosition(item, kind === "video");
      await startStream(item, requestId, resumeAt);

      if (readSettings().autosave && !isSaved(item.id) && !isSaving(item.id)) void startSave(item);

      scheduleInstallIntro();

      void loadSidecar(item.id).then((sidecar) => {
        if (requestId !== playbackRequestRef.current || !sidecar) return;
        setSbSegments(sidecar.sponsorSegments ?? []);
        setSpriteCount(sidecar.scrubSpriteCount ?? 0);
      });
    },
    [flushProgress, startStream, offlineModeRef, shuffleRef, unshuffledRef, setPlayContext, setRecentIds, setPlayerOpen],
  );

  return {
    audioRef,
    videoRef,
    activeId,
    activeIdRef,
    activeKind,
    activeKindRef,
    playlist,
    setPlaylist,
    paused,
    setPaused,
    buffering,
    setBuffering,
    duration,
    setDuration,
    sbSegments,
    spriteCount,
    playbackError,
    setPlaybackError,
    playbackRequestRef,
    retriedRef,
    localUrlRef,
    scheduleProgressFlush,
    getMediaElement,
    startStream,
    playItem,
  };
}
