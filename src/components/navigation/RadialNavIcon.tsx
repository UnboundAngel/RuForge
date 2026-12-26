import { BladeIcon } from "@/components/icons/blade/BladeIcon";
import { cn } from "@/lib/utils";

export type RadialNavIconId =
  | "download"
  | "videos"
  | "explorer"
  | "games"
  | "settings"
  | "music-home"
  | "music-explore"
  | "music-library"
  | "music-settings";

type RadialNavIconProps = {
  id: RadialNavIconId;
  size?: number;
  className?: string;
};

export function RadialNavIcon({ id, size = 22, className }: RadialNavIconProps) {
  return (
    <span
      className={cn("inline-flex items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      <BladeIcon name={id === "music-settings" ? "settings" : id} size={size} />
    </span>
  );
}
