import { motion, AnimatePresence } from "motion/react";
import { PlayPauseMorphIcon } from "@/components/ui/PlayPauseMorphIcon";
import { localImageSrc } from "@/lib/localImageSrc";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { mediaSrc } from "@/lib/mediaSrc";
import { applyMediaOutputState } from "@/applyMediaOutputState";
import { FreezeZoomPill } from "@/components/player/FreezeZoomPill";
import type { usePlayerCenterFeedback } from "@/components/player/usePlayerCenterFeedback";
import type { MediaFile } from "@/types";
import type { MiniPlaybackCore } from "./useMiniPlaybackCore";
import type { useMiniSubtitles } from "./useMiniSubtitles";
import type { useMiniTrackNav } from "./useMiniTrackNav";
import type { useMiniVideoSurface } from "./useMiniVideoSurface";

export function MiniMediaSurface({
  playingFile,
  core,
  surface,
  nav,
  subs,
  ghostMode,
  isLargeMode,
  setIsGalleryHovered,
  handleTimeUpdate,
  ghostPrevTimeRef,
  showCenterFeedback,
}: {
  playingFile: MediaFile;
  core: MiniPlaybackCore;
  surface: ReturnType<typeof useMiniVideoSurface>;
  nav: ReturnType<typeof useMiniTrackNav>;
  subs: ReturnType<typeof useMiniSubtitles>;
  ghostMode: boolean;
  isLargeMode: boolean;
  setIsGalleryHovered: (v: boolean) => void;
  handleTimeUpdate: () => void;
  ghostPrevTimeRef: React.MutableRefObject<number | null>;
  showCenterFeedback: ReturnType<typeof usePlayerCenterFeedback>["showFeedback"];
}) {
  const {
    playingAudioOnly,
    coverArtSrc,
    isPaused,
    setIsPaused,
    isMuted,
    setIsMuted,
    volumeLabel,
    mediaRef,
    videoSurfaceRef,
    endFadeGainRef,
    applyInitialMediaSeek,
    handleSeeked,
    togglePlay,
  } = core;
  const {
    freezeZoom,
    ambientCanvasRef,
    isPressing,
    mediaBlendOpacity,
    setVideoDims,
    handleMiniVideoMouseDown,
    handleMiniVideoMouseUpLeave,
  } = surface;
  const { prefetchMini, nextMini, handleAudioEnded, handleVideoPlaybackEnded } = nav;
  const { subtitleTracks, subtitleDragRowRef, subtitleOverlayTextRef, isSubtitlesEnabled } = subs;

  return (
    <>
      {playingAudioOnly ? (
        <>
          <audio
            key={playingFile.path}
            ref={mediaRef}
            className="absolute w-px h-px opacity-0 pointer-events-none"
            preload="metadata"
            autoPlay crossOrigin="anonymous"
            src={mediaSrc(playingFile.path)}
            onPause={() => setIsPaused(true)}
            onPlay={() => {
              setIsPaused(false);
              setIsGalleryHovered(false);
              if (mediaRef.current) {
                applyMediaOutputState(
                  mediaRef.current,
                  (volumeLabel / 100) * endFadeGainRef.current,
                  isMuted,
                );
              }
            }}
            onCanPlay={(e) =>
              applyMediaOutputState(
                e.currentTarget,
                (volumeLabel / 100) * endFadeGainRef.current,
                isMuted,
              )
            }
            onLoadedData={(e) =>
              applyMediaOutputState(
                e.currentTarget,
                (volumeLabel / 100) * endFadeGainRef.current,
                isMuted,
              )
            }
            onLoadedMetadata={(e) => applyInitialMediaSeek(e.currentTarget)}
            onEnded={handleAudioEnded}
            onTimeUpdate={handleTimeUpdate}
            onSeeked={handleSeeked}
          />
          {prefetchMini && nextMini && (
            <audio
              preload="auto"
              src={mediaSrc(nextMini.path)}
              className="absolute w-px h-px opacity-0 pointer-events-none"
              aria-hidden
            />
          )}
        </>
      ) : (
        <div
          ref={videoSurfaceRef}
          data-zoom={freezeZoom.dataZoom}
          className="freeze-zoom-viewport relative z-10 flex h-full w-full min-h-0 items-center justify-center transition-opacity duration-200"
          style={{ opacity: mediaBlendOpacity }}
          onMouseDown={isLargeMode && !freezeZoom.zoomed ? handleMiniVideoMouseDown : undefined}
          onMouseUp={isLargeMode ? handleMiniVideoMouseUpLeave : undefined}
          onMouseLeave={isLargeMode ? handleMiniVideoMouseUpLeave : undefined}
        >
          {isLargeMode && isPaused && !ghostMode && (
            <canvas
              ref={ambientCanvasRef}
              className="pointer-events-none absolute inset-[-15%] z-0 h-[130%] w-[130%] opacity-50 blur-[100px]"
              aria-hidden
            />
          )}
          <video
            ref={mediaRef as React.RefObject<HTMLVideoElement>}
            autoPlay
            playsInline
            preload="metadata" crossOrigin="anonymous"
            poster={coverArtSrc ? localImageSrc(coverArtSrc) : undefined}
            data-zoom={freezeZoom.dataZoom}
            className={`${!isLargeMode ? "hidden" : "h-full w-full object-contain"} freeze-zoom-media cursor-pointer pointer-events-auto`}
            style={freezeZoom.mediaStyle}
            src={mediaSrc(playingFile.path)}
            onPause={() => setIsPaused(true)}
            onPlay={() => {
              setIsPaused(false);
              setIsGalleryHovered(false);
              if (mediaRef.current) {
                applyMediaOutputState(
                  mediaRef.current,
                  (volumeLabel / 100) * endFadeGainRef.current,
                  isMuted,
                );
              }
            }}
            onCanPlay={(e) =>
              applyMediaOutputState(
                e.currentTarget,
                (volumeLabel / 100) * endFadeGainRef.current,
                isMuted,
              )
            }
            onLoadedData={(e) =>
              applyMediaOutputState(
                e.currentTarget,
                (volumeLabel / 100) * endFadeGainRef.current,
                isMuted,
              )
            }
            onLoadedMetadata={(e) => {
              const v = e.currentTarget as HTMLVideoElement;
              setVideoDims(v.videoWidth > 0 && v.videoHeight > 0 ? { w: v.videoWidth, h: v.videoHeight } : null);
              applyInitialMediaSeek(v);
            }}
            onEnded={() => {
              handleVideoPlaybackEnded();
            }}
            onTimeUpdate={handleTimeUpdate}
            onSeeking={() => {
              ghostPrevTimeRef.current = null;
            }}
            onSeeked={handleSeeked}
            onClick={() => freezeZoom.handleClick(togglePlay)}
            onDoubleClick={() => freezeZoom.handleDoubleClick(() => {})}
            onAuxClick={(e) => {
              if (e.button === 1 && mediaRef.current) {
                void getCurrentWindow().setFocus();
                const nextMuted = !mediaRef.current.muted;
                mediaRef.current.muted = nextMuted;
                setIsMuted(nextMuted);
                showCenterFeedback({
                  kind: "volume",
                  level: volumeLabel / 100,
                  muted: nextMuted,
                });
              }
            }}
          >
            {/* Subtitles only render in expanded mode */}
            {isLargeMode &&
              subtitleTracks.map((t, i) => (
                <track
                  key={`${playingFile?.path ?? ""}:${t.lang}:${i}`}
                  kind="subtitles"
                  src={t.src}
                  srcLang={t.lang}
                  label={t.label}
                />
              ))}
          </video>
          <AnimatePresence>
            {isPressing && isLargeMode && (
              <motion.div
                initial={{ opacity: 0, y: -12, x: "-50%" }}
                animate={{ opacity: 1, y: 0, x: "-50%" }}
                exit={{ opacity: 0, y: -12, x: "-50%" }}
                className="absolute top-[16%] left-1/2 z-[100] px-4 py-1.5 bg-black/50 backdrop-blur-md border border-white/10 rounded-full flex items-center gap-2 pointer-events-none"
              >
                <PlayPauseMorphIcon playing={false} size={14} className="text-white" />
                <span className="text-[10px] font-black tracking-widest text-white uppercase">
                  {isPressing === "right" ? "2.0x" : "0.5x"}
                </span>
              </motion.div>
            )}
          </AnimatePresence>
          {isLargeMode && (
            <FreezeZoomPill
              scale={freezeZoom.scale}
              onReset={freezeZoom.reset}
              className="right-4 top-14"
            />
          )}
          <div className="subtitle-overlay-host">
            <div
              ref={subtitleDragRowRef}
              data-tooltip="Drag vertically to reposition (stays above the progress bar)"
              className={`subtitle-overlay-drag-row ${isSubtitlesEnabled ? "" : "pointer-events-none"}`}
            >
              <div ref={subtitleOverlayTextRef} className="subtitle-overlay-text" aria-live="off" />
            </div>
          </div>
        </div>
      )}
      {playingAudioOnly && isLargeMode && (
        <button
          type="button"
          className="absolute inset-0 z-20 cursor-pointer pointer-events-auto bg-transparent"
          onClick={togglePlay}
          onAuxClick={(e) => {
            if (e.button === 1 && mediaRef.current) {
              void getCurrentWindow().setFocus();
              const nextMuted = !mediaRef.current.muted;
              mediaRef.current.muted = nextMuted;
              setIsMuted(nextMuted);
              showCenterFeedback({
                kind: "volume",
                level: volumeLabel / 100,
                muted: nextMuted,
              });
            }
          }}
          aria-label={isPaused ? "Play" : "Pause"}
        />
      )}
    </>
  );
}
