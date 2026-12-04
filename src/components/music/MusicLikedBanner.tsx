import { BackButton } from "../ui/BackButton";
import { LikedSongsCover } from "./LikedSongsCover";
import { formatPlaylistLength } from "./MusicPlaylistHeader";
import "./likedBanner.css";

const HEART_PATH =
  "M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z";

function BannerHeart({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d={HEART_PATH} fill="#fff" />
    </svg>
  );
}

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
        <BannerHeart className="rf-liked-banner__heart" />
        <BannerHeart className="rf-liked-banner__heart rf-liked-banner__heart--small" />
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
