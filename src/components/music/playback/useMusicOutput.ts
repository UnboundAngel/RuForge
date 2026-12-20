import { useCallback, useRef } from "react";
import { applyMediaOutputState, mediaOutputGain } from "@/applyMediaOutputState";

export function useMusicOutput(
  getPrimary: () => HTMLAudioElement | null,
  volumeRef: React.MutableRefObject<number>,
  isMutedRef: React.MutableRefObject<boolean>,
  primaryGainRef: React.MutableRefObject<number>,
) {
  const volumeRampRafRef = useRef<number | null>(null);

  const applyElOutput = useCallback(
    (el: HTMLAudioElement | null, gain: number) => {
      if (!el) return;
      applyMediaOutputState(el, volumeRef.current * gain, isMutedRef.current);
    },
    [isMutedRef, volumeRef],
  );

  const cancelVolumeRamp = useCallback(() => {
    if (volumeRampRafRef.current != null) {
      cancelAnimationFrame(volumeRampRafRef.current);
      volumeRampRafRef.current = null;
    }
  }, []);

  const applyPrimaryOutput = useCallback(() => {
    cancelVolumeRamp();
    applyElOutput(getPrimary(), primaryGainRef.current);
  }, [applyElOutput, cancelVolumeRamp, getPrimary, primaryGainRef]);

  // Ease el.volume toward the live store volume instead of jumping. Instant
  // element-volume changes click on the WebAudio-tapped graph (zipper noise),
  // most audible on the coarse keyboard steps in Music mode. The frame loop
  // reads volumeRef live so it always converges to the latest value, even on a
  // fast slider drag where the final pointer event repeats the previous value.
  const rampPrimaryVolume = useCallback(() => {
    const el = getPrimary();
    if (!el) return;
    el.muted = isMutedRef.current;
    if (volumeRampRafRef.current != null) return;
    const step = () => {
      const cur = getPrimary();
      if (!cur) {
        volumeRampRafRef.current = null;
        return;
      }
      const target = mediaOutputGain(cur, volumeRef.current * primaryGainRef.current);
      const diff = target - cur.volume;
      if (Math.abs(diff) < 0.004) {
        cur.volume = target;
        volumeRampRafRef.current = null;
        return;
      }
      cur.volume = cur.volume + diff * 0.4;
      volumeRampRafRef.current = requestAnimationFrame(step);
    };
    volumeRampRafRef.current = requestAnimationFrame(step);
  }, [getPrimary, isMutedRef, primaryGainRef, volumeRef]);

  return { applyElOutput, applyPrimaryOutput, rampPrimaryVolume, cancelVolumeRamp };
}
