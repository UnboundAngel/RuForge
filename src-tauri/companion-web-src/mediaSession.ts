import { useEffect, type RefObject } from "react";
import { artUrl } from "./components/LazyThumb";
import type { CompanionItem } from "./types";

type Options = {
  activeItem: CompanionItem | null;
  paused: boolean;
  duration: number;
  speed: number;
  getMediaElement: () => HTMLMediaElement | null;
  seek: (t: number) => void;
  skipNextRef: RefObject<() => void>;
  skipPrevRef: RefObject<() => void>;
};

/** Space plays and pauses, except while typing. */
export function useSpaceToggle(togglePlay: () => void) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as Element;
      if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") return;
      if (e.code === "Space" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        togglePlay();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [togglePlay]);
}

/** Lock screen, Dynamic Island and Control Center controls. */
export function useMediaSession({ activeItem, paused, duration, speed, getMediaElement, seek, skipNextRef, skipPrevRef }: Options) {
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    const set = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try { ms.setActionHandler(action, handler); } catch {}
    };
    set("play", () => { void getMediaElement()?.play().catch(() => {}); });
    set("pause", () => { getMediaElement()?.pause(); });
    set("previoustrack", () => skipPrevRef.current());
    set("nexttrack", () => skipNextRef.current());
    set("seekto", (d) => { if (d.seekTime != null) seek(d.seekTime); });
  }, [getMediaElement, seek, skipNextRef, skipPrevRef]);

  const id = activeItem?.id;
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    if (!activeItem) {
      navigator.mediaSession.metadata = null;
      return;
    }
    const base = { title: activeItem.title, artist: activeItem.artist ?? "RuForge", album: activeItem.album ?? "" };
    navigator.mediaSession.metadata = new MediaMetadata(
      activeItem.hasThumb
        ? {
            ...base,
            artwork: [{
              src: new URL(artUrl(activeItem.id, activeItem.thumbV, 640), window.location.origin).href,
              sizes: "640x640",
              type: "image/jpeg",
            }],
          }
        : base,
    );
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.playbackState = activeItem ? (paused ? "paused" : "playing") : "none";
    if (!activeItem || duration <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: speed,
        position: Math.min(getMediaElement()?.currentTime ?? 0, duration),
      });
    } catch {}
  }, [activeItem, paused, duration, speed, getMediaElement]);
}
