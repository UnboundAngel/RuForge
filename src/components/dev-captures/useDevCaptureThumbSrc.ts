import { useEffect, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { devCaptureThumb, isCaptureMissingError } from "../../lib/devCaptureIpc";
import { isDevCaptureClip, type DevCaptureEntry } from "../../lib/devCapturesTypes";

type ThumbState = { src: string | null; missing: boolean };

/** Cached 512px JPEG (shots) or poster frame (clips); src stays null until `enabled` and while it builds. */
export function useDevCaptureThumbSrc(entry: DevCaptureEntry, enabled: boolean): ThumbState {
  const [state, setState] = useState<ThumbState>({ src: null, missing: false });
  const { name, path, modifiedMs } = entry;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const settle = (next: ThumbState) => {
      if (!cancelled) setState(next);
    };
    void devCaptureThumb(name).then(
      (file) => settle({ src: `${convertFileSrc(file)}?v=${modifiedMs}`, missing: false }),
      (err: unknown) => {
        if (isCaptureMissingError(err)) return settle({ src: null, missing: true });
        console.error("[dev-captures] thumb failed", err);
        // A clip has no still to fall back on, and decoding the whole mp4 per tile is what made the grid heavy.
        settle({ src: isDevCaptureClip(name) ? null : `${convertFileSrc(path)}?v=${modifiedMs}`, missing: false });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [enabled, name, path, modifiedMs]);

  return state;
}
