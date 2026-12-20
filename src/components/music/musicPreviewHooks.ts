import { useEffect, useRef } from "react";
import { useOptionalMainAudioPlayback } from "@/playback/mainAudioPlaybackContext";
import {
  type PreviewSource,
  type PreviewStatus,
  previewId,
  setMusicPreviewMainBridge,
  stopMusicPreview,
  useMusicPreview,
} from "./musicPreview";

/**
 * Mount once where previews can start. Lets a preview pause the main player and hand it back,
 * stops the preview when the user starts the main player themselves, and when the page closes.
 */
export function useMusicPreviewBridge(): void {
  const playback = useOptionalMainAudioPlayback();
  const ref = useRef(playback);
  ref.current = playback;

  useEffect(() => {
    setMusicPreviewMainBridge({
      playing: () => !!ref.current && !ref.current.paused,
      pause: () => {
        if (ref.current && !ref.current.paused) ref.current.togglePlay();
      },
      resume: () => {
        if (ref.current?.paused) ref.current.togglePlay();
      },
    });
    return () => {
      stopMusicPreview();
      setMusicPreviewMainBridge(null);
    };
  }, []);

  const mainPaused = playback?.paused ?? true;
  useEffect(() => {
    if (!mainPaused && useMusicPreview.getState().id) stopMusicPreview({ resumeMain: false });
  }, [mainPaused]);
}

/** This song's preview state, or null when it isn't the one previewing. */
export function useSongPreview(source: PreviewSource): { status: PreviewStatus | null; progress: number } {
  const id = previewId(source);
  const status = useMusicPreview((s) => (s.id === id ? s.status : null));
  const progress = useMusicPreview((s) => (s.id === id ? s.progress : 0));
  return { status, progress };
}
