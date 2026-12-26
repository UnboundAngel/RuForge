import { BladeIcon } from "./blade/BladeIcon";

type Props = {
  /** False when this track has no lyrics sidecar text. */
  available?: boolean;
  size?: number;
  className?: string;
};

export function MusicLyricsMicIcon({
  available = true,
  size = 18,
  className,
}: Props) {
  // fillOpacity, not opacity: the player bar sets the svg's own opacity.
  return <BladeIcon name="lyrics" size={size} className={className} fillOpacity={available ? undefined : 0.5} />;
}
