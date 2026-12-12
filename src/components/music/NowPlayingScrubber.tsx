import { useCallback, useEffect, useRef, useState } from "react";
import { formatDuration } from "@/components/downloader/downloaderFormat";
import { useScrubberHover } from "@/hooks/useScrubberHover";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useMainAudioCurrentTime } from "@/playback/mainAudioPlaybackContext";

/** The Music player bar's seek bar: hover time, drag to scrub, and the elapsed / total times under it. */
export function NowPlayingScrubber({
  duration,
  onBeginScrub,
  onReleaseScrub,
}: {
  duration: number;
  onBeginScrub: () => void;
  onReleaseScrub: (seconds: number) => void;
}) {
  const currentTime = useMainAudioCurrentTime();
  const playingFile = useRuforgeStore((s) => s.playingFile);

  const scrubTrackRef = useRef<HTMLDivElement>(null);
  const isScrubbingRef = useRef(false);
  const scrubPctRef = useRef<number | null>(null);
  const pendingReleaseRef = useRef(false);
  const pendingReleaseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [scrubPct, setScrubPct] = useState<number | null>(null);
  const { hoverPercent, isHovering, onMouseMove, onMouseLeave } = useScrubberHover(scrubTrackRef);

  const clearPendingRelease = useCallback(() => {
    if (pendingReleaseTimeoutRef.current !== null) {
      clearTimeout(pendingReleaseTimeoutRef.current);
      pendingReleaseTimeoutRef.current = null;
    }
    scrubPctRef.current = null;
    pendingReleaseRef.current = false;
    setScrubPct(null);
  }, []);

  // Preview-on-release: clear the pending preview once currentTime catches
  // up to the seek target, with a timeout fallback so it can't get stuck.
  useEffect(() => {
    if (isScrubbingRef.current || scrubPctRef.current === null || !pendingReleaseRef.current) {
      return;
    }
    if (duration <= 0) return;
    const targetSec = (scrubPctRef.current / 100) * duration;
    if (Math.abs(currentTime - targetSec) < 0.35) {
      clearPendingRelease();
    }
  }, [currentTime, duration, clearPendingRelease]);

  // Track change: don't let a stale preview bleed into the next track.
  useEffect(() => {
    clearPendingRelease();
    isScrubbingRef.current = false;
  }, [playingFile?.path, clearPendingRelease]);

  const detachDragRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      if (pendingReleaseTimeoutRef.current !== null) {
        clearTimeout(pendingReleaseTimeoutRef.current);
      }
      detachDragRef.current?.();
    };
  }, []);

  const previewFromClientX = useCallback((clientX: number) => {
    const track = scrubTrackRef.current;
    if (!track || !duration) return null;
    const rect = track.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const pct = frac * 100;
    scrubPctRef.current = pct;
    setScrubPct(pct);
    return frac * duration;
  }, [duration]);

  const handleScrubMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    if (pendingReleaseTimeoutRef.current !== null) {
      clearTimeout(pendingReleaseTimeoutRef.current);
      pendingReleaseTimeoutRef.current = null;
    }
    pendingReleaseRef.current = false;
    onBeginScrub();
    isScrubbingRef.current = true;
    previewFromClientX(e.clientX);

    const onMove = (ev: MouseEvent) => {
      if (!isScrubbingRef.current) return;
      previewFromClientX(ev.clientX);
    };

    const onUp = (ev: MouseEvent) => {
      // Detach before the guard: a track change mid-drag clears the flag and would strand these listeners.
      detach();
      if (!isScrubbingRef.current) return;
      const finalSec = previewFromClientX(ev.clientX);
      isScrubbingRef.current = false;
      onReleaseScrub(finalSec ?? currentTime);
      if (duration > 0) {
        pendingReleaseRef.current = true;
        pendingReleaseTimeoutRef.current = setTimeout(() => {
          clearPendingRelease();
        }, 500);
      } else {
        clearPendingRelease();
      }
    };

    const detach = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      if (detachDragRef.current === detach) detachDragRef.current = null;
    };

    detachDragRef.current?.();
    detachDragRef.current = detach;
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, [currentTime, duration, onBeginScrub, onReleaseScrub, previewFromClientX, clearPendingRelease]);

  const displayDuration =
    duration > 0
      ? duration
      : playingFile && playingFile.duration > 0
        ? playingFile.duration
        : 0;
  const pct =
    isScrubbingRef.current || scrubPctRef.current !== null
      ? (scrubPctRef.current ?? scrubPct ?? 0)
      : displayDuration > 0
        ? Math.min(100, (currentTime / displayDuration) * 100)
        : 0;

  const previewPct =
    scrubPct !== null ? (scrubPctRef.current ?? scrubPct) : hoverPercent;
  const showScrubHoverTime =
    displayDuration > 0 && (isHovering || scrubPct !== null);
  const scrubHoverTimeSec = (previewPct / 100) * displayDuration;

  const displayCurrentTime =
    scrubPct !== null && displayDuration > 0
      ? ((scrubPctRef.current ?? scrubPct) / 100) * displayDuration
      : currentTime;

  return (
    <div className="relative w-full max-w-lg">
      <div
        ref={scrubTrackRef}
        className="group/scrub relative w-full cursor-pointer pb-0.5 pt-1.5"
        onMouseDown={handleScrubMouseDown}
        onMouseMove={(e) => {
          if (!isScrubbingRef.current) onMouseMove(e);
        }}
        onMouseLeave={onMouseLeave}
      >
        {showScrubHoverTime && (
          <div
            className="pointer-events-none absolute bottom-full z-10 mb-1.5 -translate-x-1/2 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums"
            style={{
              left: `clamp(1.25rem, ${previewPct}%, calc(100% - 1.25rem))`,
              color: "var(--music-text-primary)",
              background: "rgba(0, 0, 0, 0.78)",
              borderColor: "rgba(255, 255, 255, 0.14)",
            }}
          >
            {formatDuration(scrubHoverTimeSec)}
          </div>
        )}
        <div
          className="relative h-1 w-full rounded-full"
          style={{ background: "rgba(255,255,255,0.2)" }}
        >
          <div
            className="absolute inset-y-0 left-0 rounded-full pointer-events-none"
            style={{ width: `${pct}%`, background: "var(--music-text-primary)" }}
          />
          {showScrubHoverTime && (
            <div
              className="absolute inset-y-0 w-px pointer-events-none opacity-70"
              style={{
                left: `${previewPct}%`,
                background: "var(--music-text-primary)",
              }}
            />
          )}
          <div
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full opacity-0 group-hover/scrub:opacity-100 transition-opacity pointer-events-none"
            style={{ left: `${pct}%`, background: "var(--music-text-primary)" }}
          />
        </div>
      </div>
      <div className="pointer-events-none mt-0.5 flex items-center justify-between select-none">
        <span
          className="text-[10px] tabular-nums"
          style={{ color: "var(--music-text-muted)" }}
        >
          {formatDuration(displayCurrentTime)}
        </span>
        <span
          className="text-[10px] tabular-nums"
          style={{ color: "var(--music-text-muted)" }}
        >
          {displayDuration > 0 ? formatDuration(displayDuration) : "--:--"}
        </span>
      </div>
    </div>
  );
}
