import { useCallback, useEffect, useRef, useState } from "react";
import type { MediaFile } from "@/types";
import { coverSrcFor, type CoverLayer, type TrackDirection } from "./miniPlaybackHelpers";

const LAYER_PRUNE_MS = 760;

/** Drop exited crossfade layers; keep the layer for `keepId`, or the newest layer if stale. */
function pruneCoverLayers(prev: CoverLayer[], keepId: number): CoverLayer[] {
  const kept = prev.find((l) => l.id === keepId);
  if (kept) return [kept];
  return prev.length > 0 ? [prev[prev.length - 1]!] : prev;
}

export function useMiniCoverLayers() {
  const [layers, setLayers] = useState<CoverLayer[]>([]);
  const layerIdRef = useRef(0);
  const layerPruneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pushLayer = useCallback((file: MediaFile, dir: TrackDirection) => {
    const id = layerIdRef.current++;
    const coverSrc = coverSrcFor(file);
    if (layerPruneTimerRef.current) {
      clearTimeout(layerPruneTimerRef.current);
      layerPruneTimerRef.current = null;
    }
    setLayers((prev) => [...prev, { id, file, coverSrc, dir }]);
    layerPruneTimerRef.current = window.setTimeout(() => {
      setLayers((prev) => pruneCoverLayers(prev, id));
      layerPruneTimerRef.current = null;
    }, LAYER_PRUNE_MS);
  }, []);

  const clearLayers = useCallback(() => {
    setLayers([]);
    if (layerPruneTimerRef.current) {
      clearTimeout(layerPruneTimerRef.current);
      layerPruneTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => {
    if (layerPruneTimerRef.current) {
      clearTimeout(layerPruneTimerRef.current);
      layerPruneTimerRef.current = null;
    }
  }, []);

  return { layers, pushLayer, clearLayers };
}
