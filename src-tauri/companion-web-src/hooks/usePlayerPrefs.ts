import { useCallback, useEffect, useRef, useState } from "react";
import { useClockSelector } from "../playbackClock";
import {
  PLAYER_LOOP_KEY,
  PLAYER_SB_KEY,
  PLAYER_SPEED_KEY,
  readStoredLoop,
  readStoredSbEnabled,
  readStoredSpeed,
  writeLS,
} from "../playerPrefs";
import type { SponsorSegment } from "../types";

type Options = {
  activeId: string | null;
  sbSegments: SponsorSegment[];
  getMediaElement: () => HTMLMediaElement | null;
};

export function usePlayerPrefs({ activeId, sbSegments, getMediaElement }: Options) {
  const [loop, setLoopState] = useState(readStoredLoop);
  const [speed, setSpeedState] = useState(readStoredSpeed);
  const [sbEnabled, setSbEnabledState] = useState(readStoredSbEnabled);

  const setLoop = useCallback((l: boolean) => {
    setLoopState(l);
    const el = getMediaElement();
    if (el) el.loop = l;
    writeLS(PLAYER_LOOP_KEY, l ? "1" : "0");
  }, [getMediaElement]);

  const changeSpeed = useCallback((next: number) => {
    setSpeedState(next);
    const el = getMediaElement();
    if (el) el.playbackRate = next;
    writeLS(PLAYER_SPEED_KEY, String(next));
  }, [getMediaElement]);

  const setSbEnabled = useCallback((e: boolean) => {
    setSbEnabledState(e);
    writeLS(PLAYER_SB_KEY, e ? "1" : "0");
  }, []);

  const activeSbSegment = useClockSelector((t) => {
    if (!sbEnabled) return null;
    return (
      sbSegments.find((s) => s.actionType === "skip" && t >= s.segment[0] && t < s.segment[1] - 0.25) ?? null
    );
  });

  const sbSkippedRef = useRef(new Set<string>());
  useEffect(() => { sbSkippedRef.current.clear(); }, [activeId]);
  useEffect(() => {
    if (!activeSbSegment) return;
    const key = activeSbSegment.UUID ?? `${activeSbSegment.segment[0]}-${activeSbSegment.segment[1]}`;
    if (sbSkippedRef.current.has(key)) return;
    sbSkippedRef.current.add(key);
    const el = getMediaElement();
    if (el) el.currentTime = activeSbSegment.segment[1];
  }, [activeSbSegment, getMediaElement]);

  const skipSbSegment = useCallback(() => {
    if (!activeSbSegment) return;
    const el = getMediaElement();
    if (el) el.currentTime = activeSbSegment.segment[1];
  }, [activeSbSegment, getMediaElement]);

  return { loop, setLoop, speed, changeSpeed, sbEnabled, setSbEnabled, activeSbSegment, skipSbSegment };
}
