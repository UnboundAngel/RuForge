import { HeartSolid } from "@/components/icons/blade/icons";
import { BackButton } from "../ui/BackButton";
import { LikedSongsCover } from "./LikedSongsCover";
import { formatPlaylistLength } from "./musicPlaylistLength";
import "./likedBanner.css";

type Props = {
  songCount: number;
  totalSeconds: number;
  onBack: () => void;
};

export function MusicLikedBanner({ songCount, totalSeconds, onBack }: Props) {
  return (
    <div className="rf-liked-banner">
      <div className="rf-liked-banner__wash" />
      <div className="rf-liked-banner__decor">
        <HeartSolid className="rf-liked-banner__heart text-white" aria-hidden />
        <HeartSolid className="rf-liked-banner__heart rf-liked-banner__heart--small text-white" aria-hidden />
      </div>

      <BackButton onClick={onBack} className="absolute top-3 left-4 z-20" />

      <div className="relative flex items-end gap-6 px-6 pt-14 pb-6">
        <LikedSongsCover className="rf-liked-banner__cover" />
        <div className="min-w-0 flex-1 pb-1">
          <p className="text-sm font-medium text-white">Playlist</p>
          <h1 className="rf-liked-banner__title my-2 truncate">Liked Songs</h1>
          <p className="text-sm text-white/70">
            {songCount} {songCount === 1 ? "song" : "songs"}
            {totalSeconds > 0 && `, ${formatPlaylistLength(totalSeconds)}`}
          </p>
        </div>
      </div>
    </div>
  );
}
