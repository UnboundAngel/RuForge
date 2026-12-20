import { useMemo } from "react";
import { motion } from "framer-motion";
import { FallbackImg } from "@/components/ui/FallbackImg";
import { isLikelyImageUrl, type MusicPlaylistInfo } from "@/lib/musicExploreTracks";
import { MusicMissingCover } from "../MusicMissingCover";

export function ExplorePlaylistCard({
  pl,
  index,
  artistThumbnail,
  onClick,
}: {
  pl: MusicPlaylistInfo;
  index: number;
  artistThumbnail?: string | null;
  onClick: () => void;
}) {
  const thumbCandidates = useMemo(
    () =>
      [pl.thumbnail, artistThumbnail].filter(
        (u): u is string => typeof u === "string" && u.trim() !== "" && isLikelyImageUrl(u),
      ),
    [pl.thumbnail, artistThumbnail],
  );
  return (
    <motion.button
      type="button"
      onClick={onClick}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, delay: index * 0.045, ease: "easeOut" }}
      className="flex items-center gap-2 w-full px-2 py-2 rounded-lg text-left transition-colors"
      style={{ background: "var(--music-surface-raised)" }}
      onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = "color-mix(in srgb, var(--music-surface-raised) 80%, white 20%)")}
      onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = "var(--music-surface-raised)")}
    >
      <FallbackImg
        src={thumbCandidates}
        referrerPolicy="no-referrer"
        className="w-9 h-9 rounded object-cover shrink-0"
        style={{ borderRadius: "var(--music-card-radius)" }}
        fallback={<MusicMissingCover className="w-9 h-9 shrink-0 rounded-[var(--music-card-radius)]" />}
      />
      <div className="flex-1 min-w-0">
        <div className="text-[11px] font-medium truncate" style={{ color: "var(--music-text-primary)" }}>{pl.title}</div>
        {pl.trackCount != null && (
          <div className="text-[10px] mt-0.5" style={{ color: "var(--music-text-muted)" }}>{pl.trackCount} songs</div>
        )}
      </div>
    </motion.button>
  );
}
