import { useState, type RefObject } from "react";
import { motion, type MotionValue } from "motion/react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { mediaSrc } from "@/lib/mediaSrc";
import type { LoopMode } from "@/playbackLoopStorage";
import { AudioHeroStage } from "../player/AudioHeroStage";
import type { useFreezeFrameZoom } from "../../hooks/useFreezeFrameZoom";
import type { PlayerCore } from "./types";
import type { usePlayerSubtitles } from "./usePlayerSubtitles";
import type { usePlayerTransport } from "./usePlayerTransport";
import type { useHoldSpeed } from "./useHoldSpeed";
import type { useAudioDelegation } from "./useAudioDelegation";
import type { useVideoBackdrop } from "./useVideoBackdrop";

/** Local `<video>` / `<audio>` plus the click, wheel and hold gestures on top of it. */
export function PlayerMedia({
  core,
  transport,
  hold,
  subs,
  audio,
  backdrop,
  freezeZoom,
  zoomViewportRef,
  commentsVideoScale,
  commentsVideoTranslateX,
  coverArtSrc,
  volume,
  isMuted,
  loopMode,
  events,
}: {
  core: PlayerCore;
  transport: ReturnType<typeof usePlayerTransport>;
  hold: ReturnType<typeof useHoldSpeed>;
  subs: ReturnType<typeof usePlayerSubtitles>;
  audio: ReturnType<typeof useAudioDelegation>;
  backdrop: ReturnType<typeof useVideoBackdrop>;
  freezeZoom: ReturnType<typeof useFreezeFrameZoom>;
  zoomViewportRef: RefObject<HTMLDivElement | null>;
  commentsVideoScale: MotionValue<number>;
  commentsVideoTranslateX: MotionValue<number>;
  coverArtSrc: string | null | undefined;
  volume: number;
  isMuted: boolean;
  loopMode: LoopMode;
  events: {
    handleTimeUpdate: () => void;
    handleSeeked: () => void;
    handleLoadedMetadata: () => void;
    handleDurationChange: () => void;
    handlePlaybackEnded: () => void;
  };
}) {
  const { file, audioOnly, audioDelegated, hostAudio, mediaRef, isPaused, setIsPaused, syncPausedFromMedia, syncVideoBridgeTelemetry, registerVideoMediaIfActive, bindVideoRef } = core;
  const { togglePlay, toggleFullscreen, changeVolume, handleAuxClickMute, handleMediaCanPlay } = transport;
  const { handleMouseDown, handleMouseUp } = hold;
  const { audioMediaSrc, prefetchAudioRef, prefetchNextEnabled, nextInFolder } = audio;
  const { handleTimeUpdate, handleSeeked, handleLoadedMetadata, handleDurationChange, handlePlaybackEnded } = events;
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);

  return (
    <div className="absolute inset-0">
      {audioOnly ? (
        <>
          {!audioDelegated && (
            <>
              <audio
                crossOrigin="anonymous"
                ref={(node) => {
                  mediaRef.current = node;
                  setAudioEl(node);
                  if (node) {
                    node.crossOrigin = "anonymous";
                    if (audioMediaSrc && node.src !== audioMediaSrc) {
                      node.src = audioMediaSrc;
                    }
                  }
                }}
                className="absolute w-px h-px opacity-0 pointer-events-none"
                preload="metadata"
                autoPlay
                onCanPlay={(e) => handleMediaCanPlay(e.currentTarget)}
                onTimeUpdate={handleTimeUpdate}
                onSeeked={handleSeeked}
                onLoadedMetadata={handleLoadedMetadata}
                onDurationChange={handleDurationChange}
                onPause={() => setIsPaused(true)}
                onPlay={() => setIsPaused(false)}
                onEnded={() => {
                  if (loopMode !== "one") handlePlaybackEnded();
                }}
              />
              {prefetchNextEnabled && nextInFolder && (
                <audio
                  crossOrigin="anonymous"
                  ref={prefetchAudioRef}
                  preload="auto"
                  className="absolute w-px h-px opacity-0 pointer-events-none"
                  aria-hidden
                />
              )}
            </>
          )}
          <div
            className="absolute inset-0"
            onClick={togglePlay}
            onDoubleClick={toggleFullscreen}
            onMouseDown={handleMouseDown}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onAuxClick={handleAuxClickMute} data-native-wheel
            onWheel={(e) => {
              if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
              if (e.deltaY === 0) return;
              changeVolume(Math.min(1, Math.max(0, volume + (e.deltaY > 0 ? -0.05 : 0.05))));
            }}
          >
            <AudioHeroStage
              coverSrc={coverArtSrc ? convertFileSrc(coverArtSrc) : null}
              audioEl={audioDelegated && hostAudio ? hostAudio.audioEl : audioEl}
              connectKey={file.path}
              isPaused={isPaused}
              isMuted={isMuted}
            />
          </div>
        </>
      ) : (
        <motion.div
          className="absolute inset-0 flex items-center justify-center transform-gpu"
          style={{ scale: commentsVideoScale, x: commentsVideoTranslateX }}
        >
          <canvas
            ref={backdrop.ambientCanvasRef}
            className="absolute inset-[-15%] w-[130%] h-[130%] z-0 blur-[100px] opacity-50 pointer-events-none transition-opacity duration-700"
            aria-hidden
          />
          <div
            ref={zoomViewportRef}
            data-zoom={freezeZoom.dataZoom}
            className="freeze-zoom-viewport relative z-10 flex h-full w-full min-h-0 items-center justify-center transition-opacity duration-200"
            style={{ opacity: backdrop.mediaBlendOpacity }}
          >
            <video
              ref={bindVideoRef}
              src={mediaSrc(file.path)}
              crossOrigin="anonymous"
              data-zoom={freezeZoom.dataZoom}
              className="freeze-zoom-media relative h-full w-full object-contain"
              style={freezeZoom.mediaStyle}
              autoPlay
              playsInline
              preload="auto"
              poster={coverArtSrc ? convertFileSrc(coverArtSrc) : undefined}
              onCanPlay={(e) => {
                handleMediaCanPlay(e.currentTarget);
                registerVideoMediaIfActive(e.currentTarget);
              }}
              onTimeUpdate={handleTimeUpdate}
              onSeeked={handleSeeked}
              onLoadedMetadata={handleLoadedMetadata}
              onDurationChange={handleDurationChange}
              onPause={() => {
                syncPausedFromMedia(true);
                syncVideoBridgeTelemetry();
              }}
              onPlay={() => {
                syncPausedFromMedia(false);
                syncVideoBridgeTelemetry();
                registerVideoMediaIfActive(mediaRef.current);
              }}
              onEnded={() => {
                if (loopMode !== "one") handlePlaybackEnded();
              }}
              onClick={() => freezeZoom.handleClick(togglePlay)}
              onDoubleClick={() => freezeZoom.handleDoubleClick(toggleFullscreen)}
              onMouseDown={freezeZoom.zoomed ? undefined : handleMouseDown}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
              onAuxClick={handleAuxClickMute} data-native-wheel
              onWheel={(e) => {
                if (e.ctrlKey) return;
                if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
                if (e.deltaY === 0) return;
                changeVolume(Math.min(1, Math.max(0, volume + (e.deltaY > 0 ? -0.05 : 0.05))));
              }}
            >
              {subs.subtitleTracks.map((t, i) => (
                <track key={`${file.path}:${t.lang}:${i}`} kind="subtitles" src={t.src} srcLang={t.lang} label={t.label} />
              ))}
            </video>
            <div className="subtitle-overlay-host">
              <div
                ref={subs.subtitleDragRowRef}
                data-tooltip="Drag vertically to reposition (stays above the progress bar)"
                className={`subtitle-overlay-drag-row ${subs.isSubtitlesEnabled ? "" : "pointer-events-none"}`}
              >
                <div ref={subs.subtitleOverlayTextRef} className="subtitle-overlay-text" aria-live="off" />
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}
