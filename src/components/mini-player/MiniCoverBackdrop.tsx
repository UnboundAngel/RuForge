import { convertFileSrc } from "@tauri-apps/api/core";
import type { MediaFile } from "@/types";

export function MiniCoverBackdrop({
  playingFile,
  coverArtSrc,
  playingAudioOnly,
  isSmallMode,
  isCompactMode,
  isLargeMode,
  isHovering,
  isDragging,
}: {
  playingFile: MediaFile | null;
  coverArtSrc: string | null | undefined;
  playingAudioOnly: boolean;
  isSmallMode: boolean;
  isCompactMode: boolean;
  isLargeMode: boolean;
  isHovering: boolean;
  isDragging: boolean;
}) {
  if (!(playingFile && coverArtSrc && (playingAudioOnly || isSmallMode || isCompactMode))) return null;
  return (
    <>
      {/* Small / compact: full-bleed art with horizontal fade into the chrome (no letterboxed brick). */}
      {(isSmallMode || isCompactMode) && (
        <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
          <img
            src={convertFileSrc(coverArtSrc)}
            alt=""
            className="h-full w-full object-cover object-left"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-black/40 via-30% to-black to-60%" />
          {isCompactMode && (
            <div
              className={`absolute inset-0 bg-gradient-to-t from-black/75 to-black/35 transition-opacity duration-200 ${
                isHovering || isDragging ? "opacity-100" : "opacity-0"
              }`}
              aria-hidden
            />
          )}
        </div>
      )}

      {/* Large audio: cover fills the frame; controls sit on a bottom scrim (no letterboxed card). */}
      {isLargeMode && playingAudioOnly && (
        <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
          <img
            src={convertFileSrc(coverArtSrc)}
            alt=""
            className="h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-black/55 to-black/95" />
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-black/25 to-black/70" />
        </div>
      )}
    </>
  );
}
