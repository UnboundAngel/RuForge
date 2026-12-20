import { useState, useEffect, useMemo, useCallback } from "react";
import { isAudioOnlyPath } from "@/mediaKind";
import { useScrubberHover } from "@/hooks/useScrubberHover";
import { useScrubberThumbs } from "@/useScrubberThumbs";
import { chaptersFromDescription } from "@/lib/videoDescription";
import {
  chapterAtTime,
  normalizeChapters,
  timeForScrubberClientX,
  timeForScrubberPercent,
} from "@/chapters";
import type { MiniPlaybackCore } from "./useMiniPlaybackCore";

export function useMiniScrub(
  core: MiniPlaybackCore,
  descriptionText: string | null,
  subtitleLayoutLimitRef: React.MutableRefObject<HTMLDivElement | null>,
) {
  const {
    playingFile,
    duration,
    currentTime,
    progress,
    scrubPreviewRatio,
    mediaRef,
    wasPlayingBeforeScrubRef,
    applySeekRatio,
  } = core;
  const { hoverPercent: scrubHoverPercent, isHovering: isScrubHovering, onMouseMove: onScrubberMouseMove, onMouseLeave: onScrubberMouseLeave, setHoverPercentDirect } = useScrubberHover();
  const hoverProgress = isScrubHovering ? scrubHoverPercent / 100 : null;

  const hasPlayingFile = Boolean(playingFile);
  const fileChapters = playingFile?.chapters;
  const fileDuration = playingFile?.duration ?? 0;

  const chapters = useMemo(() => {
    if (!hasPlayingFile) return null;
    const dur =
      isFinite(duration) && duration > 0
        ? duration
        : fileDuration > 0
          ? fileDuration
          : 0;
    return (
      normalizeChapters(fileChapters, dur) ??
      normalizeChapters(chaptersFromDescription(descriptionText, dur), dur)
    );
  }, [hasPlayingFile, fileChapters, fileDuration, duration, descriptionText]);

  const [scrubberBarWidthPx, setScrubberBarWidthPx] = useState(0);
  // The scrub strip unmounts whenever the controls hide: measure each element it mounts as, and drop hover
  // state on unmount since no mouseleave fires for a removed element.
  const [scrubStripEl, setScrubStripEl] = useState<HTMLDivElement | null>(null);
  const attachScrubStrip = useCallback(
    (el: HTMLDivElement | null) => {
      subtitleLayoutLimitRef.current = el;
      setScrubStripEl(el);
      if (!el) onScrubberMouseLeave();
    },
    [onScrubberMouseLeave, subtitleLayoutLimitRef],
  );
  useEffect(() => {
    if (!scrubStripEl) return;
    const sync = () => setScrubberBarWidthPx(scrubStripEl.getBoundingClientRect().width);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(scrubStripEl);
    return () => ro.disconnect();
  }, [scrubStripEl]);

  const spriteHover = useMemo(() => {
    if (!isScrubHovering) return null;
    const dur =
      isFinite(duration) && duration > 0
        ? duration
        : fileDuration > 0
          ? fileDuration
          : 0;
    if (!isFinite(dur) || dur <= 0) return null;
    const hoverTimeSec =
      chapters && chapters.length >= 2 && scrubberBarWidthPx > 0
        ? timeForScrubberPercent(chapters, dur, scrubHoverPercent, scrubberBarWidthPx)
        : (scrubHoverPercent / 100) * dur;
    return { hoverTimeSec, isActive: true as const };
  }, [
    isScrubHovering,
    scrubHoverPercent,
    duration,
    fileDuration,
    chapters,
    scrubberBarWidthPx,
  ]);

  const scrubberThumbs = useScrubberThumbs(playingFile?.path, {
    audioOnly: playingFile ? isAudioOnlyPath(playingFile.path) : true,
    allowGenerate: false,
    initialPaths: playingFile?.scrubSpritePaths,
    scrubSpritesComplete: playingFile?.scrubSpritesComplete,
    spriteHover,
  });

  const resolveScrubTime = useCallback(
    (clientX: number, bar: HTMLElement): number => {
      const rect = bar.getBoundingClientRect();
      const v = mediaRef.current;
      if (rect.width <= 0 || !v || !isFinite(v.duration)) return 0;
      const dur = duration > 0 ? duration : v.duration;
      return timeForScrubberClientX(
        chapters,
        dur,
        clientX,
        rect.left,
        rect.width,
      );
    },
    [chapters, duration, mediaRef],
  );

  const applySeekTime = useCallback(
    (t: number, opts?: { persist?: boolean }) => {
      const v = mediaRef.current;
      if (!v || !isFinite(v.duration) || v.duration <= 0) return;
      applySeekRatio(t / v.duration, opts);
    },
    [applySeekRatio, mediaRef],
  );

  const seekRatioFromClientX = (clientX: number, bar: HTMLElement) => {
    const rect = bar.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  };

  const handleScrubberBarMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !mediaRef.current) return;
    e.preventDefault();
    const bar = e.currentTarget;
    const v = mediaRef.current;
    if (!isFinite(v.duration)) return;

    wasPlayingBeforeScrubRef.current = !v.paused;
    if (wasPlayingBeforeScrubRef.current) v.pause();

    const r0 = seekRatioFromClientX(e.clientX, bar);
    setHoverPercentDirect(r0 * 100);
    applySeekTime(resolveScrubTime(e.clientX, bar));

    const onMove = (ev: MouseEvent) => {
      const r = seekRatioFromClientX(ev.clientX, bar);
      setHoverPercentDirect(r * 100);
      applySeekTime(resolveScrubTime(ev.clientX, bar));
    };

    const onUp = (ev: MouseEvent) => {
      applySeekTime(resolveScrubTime(ev.clientX, bar), { persist: true });
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);

      if (wasPlayingBeforeScrubRef.current && mediaRef.current) {
        const media = mediaRef.current;
        const startPlay = () => {
          void media.play().catch(() => {});
        };
        if (media.seeking) {
          media.addEventListener("seeked", startPlay, { once: true });
        } else {
          requestAnimationFrame(() => {
            if (media.seeking) {
              media.addEventListener("seeked", startPlay, { once: true });
            } else {
              startPlay();
            }
          });
        }
      }
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const handleMouseMoveScrubber = onScrubberMouseMove;

  const handleScrubberMouseLeave = () => {
    onScrubberMouseLeave();
  };

  const scrubBarProgressPct = scrubPreviewRatio !== null ? scrubPreviewRatio * 100 : progress;

  const activeChapter = useMemo(
    () => (chapters ? chapterAtTime(chapters, currentTime) : null),
    [chapters, currentTime],
  );

  return {
    chapters,
    activeChapter,
    hoverProgress,
    attachScrubStrip,
    scrubberThumbs,
    handleScrubberBarMouseDown,
    handleMouseMoveScrubber,
    handleScrubberMouseLeave,
    scrubBarProgressPct,
  };
}
