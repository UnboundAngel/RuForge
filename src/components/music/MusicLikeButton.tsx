import { useMemo } from "react";
import { motion } from "framer-motion";
import { LIKE_IDLE } from "@/components/icons/blade/bladeLike";
import { LikeIcon } from "@/components/icons/blade/BladeLikeIcon";
import type { MediaFile } from "@/types";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { cn } from "@/lib/utils";
import { primaryArtist } from "./musicArtist";
import { musicTrackIdentityKey } from "./musicShelfDedup";
import { isLikedKey } from "./musicLikedTracks";

type Props = {
  file: MediaFile;
  className?: string;
  /** Match sibling controls (now playing transport uses 17, row menus use 15). */
  size?: number;
};

export function MusicLikeButton({ file, className, size = 17 }: Props) {
  const identityKey = useMemo(
    () => musicTrackIdentityKey(file, primaryArtist),
    [file],
  );
  const liked = useRuforgeStore((s) => isLikedKey(s.musicLikedKeys, identityKey));
  const toggleMusicLike = useRuforgeStore((s) => s.toggleMusicLike);

  return (
    <button
      type="button"
      className={cn(
        "relative shrink-0 flex h-8 w-8 items-center justify-center rounded-full border-0 bg-transparent overflow-visible",
        className,
      )}
      style={{ color: liked ? "var(--music-accent)" : LIKE_IDLE }}
      aria-label={liked ? "Remove from Liked Songs" : "Add to Liked Songs"}
      aria-pressed={liked}
      onClick={(e) => {
        e.stopPropagation();
        toggleMusicLike(file);
      }}
    >
      {/* Keyed by track: another track's heart starts at rest. */}
      <motion.div
        key={identityKey}
        className="relative flex items-center justify-center"
        initial={false}
        animate={{ scale: liked ? 1.08 : 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 15 }}
      >
        <LikeIcon liked={liked} size={size} />
      </motion.div>
    </button>
  );
}
