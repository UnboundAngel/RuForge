import type { CSSProperties } from "react";
import { BladeIcon } from "@/components/icons/blade/BladeIcon";
import { PLAYER_PLAYBACK_SPEEDS } from "@/hooks/usePlayerKeyboardShortcuts";

const SLOWEST = PLAYER_PLAYBACK_SPEEDS[0];
const FASTEST = PLAYER_PLAYBACK_SPEEDS[PLAYER_PLAYBACK_SPEEDS.length - 1];

export const SpeedIcon = ({ speed, className = "" }: { speed: number; className?: string }) => {
  const reach = speed < 1 ? 1 - SLOWEST : FASTEST - 1;
  const needle = ((speed - 1) / reach) * 70;
  return <BladeIcon name="speed" className={className} style={{ "--needle": `${needle}deg` } as CSSProperties} />;
};
