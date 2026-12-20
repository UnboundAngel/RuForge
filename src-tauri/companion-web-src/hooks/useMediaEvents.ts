import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction, type SyntheticEvent } from "react";
import { setClock } from "../playbackClock";
import { readSettings } from "../settings";
import { fetchLibrary } from "../api";
import type { CompanionItem, MediaMode, SessionState } from "../types";
import { sessionStateForAuthCode } from "./sessionAuth";
import type { usePlayback } from "./usePlayback";

type Playback = ReturnType<typeof usePlayback>;

type Options = {
  items: CompanionItem[];
  etagRef: MutableRefObject<string | null>;
  setSession: Dispatch<SetStateAction<SessionState>>;
  skipNextRef: MutableRefObject<() => void>;
  playback: Pick<
    Playback,
    | "activeIdRef"
    | "activeKindRef"
    | "playbackRequestRef"
    | "retriedRef"
    | "localUrlRef"
    | "setPaused"
    | "setBuffering"
    | "setDuration"
    | "setPlaybackError"
    | "scheduleProgressFlush"
    | "startStream"
  >;
};

export function useMediaEvents({ items, etagRef, setSession, skipNextRef, playback }: Options) {
  const {
    activeIdRef,
    activeKindRef,
    playbackRequestRef,
    retriedRef,
    localUrlRef,
    setPaused,
    setBuffering,
    setDuration,
    setPlaybackError,
    scheduleProgressFlush,
    startStream,
  } = playback;

  const handleMediaError = useCallback(async (el: HTMLMediaElement) => {
    const id = activeIdRef.current;
    const item = items.find((i) => i.id === id);
    if (!id || !item) return;
    const requestId = playbackRequestRef.current;
    if (localUrlRef.current && el.currentSrc === localUrlRef.current) {
      setPaused(true);
      setPlaybackError("This saved copy won't play. Remove it and save it again.");
      return;
    }
    const lib = await fetchLibrary(etagRef.current);
    if (requestId !== playbackRequestRef.current) return;
    if (!lib.ok && lib.error.kind === "session") {
      setSession(sessionStateForAuthCode(lib.error.code ?? ""));
      return;
    }
    if (!lib.ok) {
      setPlaybackError("Lost the connection to your PC. Check that RuForge is open and Tailscale is on.");
      setPaused(true);
      return;
    }
    // Media errors hide the HTTP status, so ask the server directly.
    const status = await fetch(el.currentSrc, { headers: { Range: "bytes=0-0" }, cache: "no-store" })
      .then((r) => r.status)
      .catch(() => 0);
    if (requestId !== playbackRequestRef.current) return;
    const at = el.currentTime;
    if ((status === 403 || status === 410 || at > 0) && retriedRef.current !== id) {
      retriedRef.current = id;
      await startStream(item, requestId, at);
      return;
    }
    setPaused(true);
    if (status === 404) {
      setPlaybackError("This file is gone from your PC. It may have been moved or deleted.");
    } else if (status === 200 || status === 206) {
      setPlaybackError("This file won't play on this device.");
    } else {
      setPlaybackError("Playback stopped. Try it again.");
    }
  }, [items, startStream, etagRef, setSession, activeIdRef, playbackRequestRef, localUrlRef, retriedRef, setPaused, setPlaybackError]);

  return useCallback(
    (kind: MediaMode) => {
      const mine = () => activeKindRef.current === kind;
      return {
        onPlay: () => { if (mine()) setPaused(false); },
        onPause: () => { if (mine()) { setPaused(true); setBuffering(false); } },
        onWaiting: () => { if (mine()) setBuffering(true); },
        onPlaying: () => { if (mine()) setBuffering(false); },
        onTimeUpdate: (e: SyntheticEvent<HTMLMediaElement>) => {
          if (!mine()) return;
          const el = e.currentTarget;
          const dur = Number.isFinite(el.duration) ? el.duration : 0;
          setClock(el.currentTime);
          if (dur) setDuration(dur);
          scheduleProgressFlush(el.currentTime, dur, el.paused ? "paused" : "playing");
        },
        onDurationChange: (e: SyntheticEvent<HTMLMediaElement>) => {
          if (mine() && Number.isFinite(e.currentTarget.duration)) setDuration(e.currentTarget.duration);
        },
        onEnded: (e: SyntheticEvent<HTMLMediaElement>) => {
          if (!mine()) return;
          const el = e.currentTarget;
          scheduleProgressFlush(el.currentTime, Number.isFinite(el.duration) ? el.duration : 0, "ended");
          if (!el.loop && readSettings().autoplay) skipNextRef.current();
        },
        onError: (e: SyntheticEvent<HTMLMediaElement>) => {
          const el = e.currentTarget;
          if (!mine() || !el.getAttribute("src")) return;
          setBuffering(false);
          void handleMediaError(el);
        },
      };
    },
    [handleMediaError, scheduleProgressFlush, activeKindRef, setPaused, setBuffering, setDuration, skipNextRef],
  );
}
