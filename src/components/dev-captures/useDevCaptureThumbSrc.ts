import { useEffect, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { devCaptureThumb } from "../../lib/devCaptureIpc";
import type { DevCaptureEntry } from "../../lib/devCapturesTypes";

/** Cached 512px JPEG for a shot; null while it builds. Falls back to the full PNG if Rust cannot make one. */
export function useDevCaptureThumbSrc(entry: DevCaptureEntry, enabled: boolean): string | null {
  const [src, setSrc] = useState<string | null>(null);
  const { name, path, modifiedMs } = entry;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void devCaptureThumb(name)
      .catch((err) => {
        console.error("[dev-captures] thumb failed", err);
        return path;
      })
      .then((file) => {
        if (!cancelled) setSrc(`${convertFileSrc(file)}?v=${modifiedMs}`);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, name, path, modifiedMs]);

  return src;
}
