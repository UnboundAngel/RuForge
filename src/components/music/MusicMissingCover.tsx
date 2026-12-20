import missingCoverArt from "@/assets/missing-cover.svg";
import { cn } from "@/lib/utils";

/** Art for a cover that is missing or failed to load. Size it through className. */
export function MusicMissingCover({ className, round }: { className?: string; round?: boolean }) {
  return (
    <img
      src={missingCoverArt}
      alt=""
      draggable={false}
      className={cn("block object-cover select-none", round && "rounded-full", className)}
    />
  );
}
