import { useMemo, useState } from "react";
import { localThumbSrc } from "@/lib/localImageSrc";
import { Shuffle, Play, MoreHorizontal } from "lucide-react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useOptionalMainAudioPlayback } from "@/playback/mainAudioPlaybackContext";
import { isAudioOnlyPath, bestCoverPath } from "@/mediaKind";
import { flattenGalleryScanToMediaFiles } from "@/galleryScan";
import { formatDuration } from "@/components/downloader/downloaderFormat";
import type { MediaFile } from "@/types";
import { resolveLikedFiles } from "./musicLikedTracks";
import { buildSmartShuffleOrder } from "./musicSmartShuffle";
import { MusicLikedBanner } from "./MusicLikedBanner";
import { MusicLikeButton } from "./MusicLikeButton";
import { MusicRowContextMenu, type MusicRowContextMenuState } from "./MusicRowContextMenu";
import { musicQueueSource, type MusicQueueSource } from "./musicQueueSource";
import { MusicTrackIndexPlay } from "./MusicTrackIndexPlay";
import { MusicMissingCover } from "./MusicMissingCover";
import { musicTrackDragProps } from "./musicDragImage";

const LIKED_SOURCE = musicQueueSource("liked", "Liked Songs");

type TrackRowProps = {
  file: MediaFile;
  index: number;
  isPlaying: boolean;
  onClick: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  menuOpen?: boolean;
};

function TrackRow({ file, index, isPlaying, onClick, onContextMenu, menuOpen }: TrackRowProps) {
  const cover = bestCoverPath(file);
  const coverSrc = cover ? localThumbSrc(cover) : null;
  const artist = file.artist ?? file.albumArtist ?? "";
  const playback = useOptionalMainAudioPlayback();
  const showPauseOnHover = isPlaying && playback != null && !playback.paused;

  return (
    <div
      {...musicTrackDragProps(file)}
      className="group/row flex items-center gap-3 px-4 py-2 rounded w-full transition-colors cursor-pointer"
      onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = "var(--music-surface-raised)")}
      onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = "")}
      onClick={onClick}
      onContextMenu={(e) => { e.preventDefault(); onContextMenu?.(e); }}
    >
      <MusicTrackIndexPlay indexLabel={index + 1} isPlaying={isPlaying} showPause={showPauseOnHover} />
      {coverSrc ? (
        <img src={coverSrc} alt="" className="w-11 h-11 shrink-0 object-cover" style={{ borderRadius: "var(--music-card-radius)" }} />
      ) : (
        <MusicMissingCover className="w-11 h-11 shrink-0 rounded-[var(--music-card-radius)]" />
      )}
      <div className="flex-1 min-w-0">
        <div
          className="text-sm font-bold truncate"
          style={{ color: isPlaying ? "var(--music-accent)" : "var(--music-text-primary)" }}
        >
          {file.name}
        </div>
        {artist && (
          <div className="text-xs truncate mt-0.5" style={{ color: "var(--music-text-secondary)" }}>{artist}</div>
        )}
      </div>
      <div className="text-xs shrink-0 w-12 text-right" style={{ color: "var(--music-text-muted)" }}>
        {formatDuration(file.duration)}
      </div>
      <MusicLikeButton
        file={file}
        className={menuOpen ? "opacity-100" : "opacity-0 group-hover/row:opacity-100 shrink-0"}
        size={15}
      />
      {onContextMenu && (
        <button
          type="button"
          className={`shrink-0 w-7 h-7 flex items-center justify-center rounded-full border-0 bg-transparent transition-opacity duration-100 ${menuOpen ? "opacity-100" : "opacity-0 group-hover/row:opacity-100"}`}
          style={{ color: "var(--music-text-muted)" }}
          onClick={(e) => { e.stopPropagation(); onContextMenu(e); }}
          aria-label="More options"
        >
          <MoreHorizontal size={15} />
        </button>
      )}
    </div>
  );
}

type Props = {
  onPlayFile: (
    file: MediaFile,
    playlist: MediaFile[],
    source: MusicQueueSource,
    opts?: { shuffle?: boolean },
  ) => void;
  onBack: () => void;
};

export function MusicLikedView({ onPlayFile, onBack }: Props) {
  const entries = useRuforgeStore((s) => s.entries);
  const playingFile = useRuforgeStore((s) => s.playingFile);
  const musicDetail = useRuforgeStore((s) => s.musicDetail);
  const musicLikedKeys = useRuforgeStore((s) => s.musicLikedKeys);
  const [menu, setMenu] = useState<MusicRowContextMenuState | null>(null);

  const handleBack = () => {
    if (musicDetail?.kind === "liked" && musicDetail.backTo === "profile") {
      useRuforgeStore.setState({ musicDetail: { kind: "profile" } });
      return;
    }
    onBack();
  };

  const tracks = useMemo(() => {
    const all = flattenGalleryScanToMediaFiles(entries).filter((f) => isAudioOnlyPath(f.path));
    return resolveLikedFiles(all);
  }, [entries, musicLikedKeys]);

  const totalDuration = useMemo(() => tracks.reduce((s, t) => s + t.duration, 0), [tracks]);

  const handleShuffle = () => {
    if (tracks.length === 0) return;
    const shuffled = buildSmartShuffleOrder({
      pool: tracks,
      likedKeys: musicLikedKeys,
      seed: Date.now() & 0xffffffff,
    });
    onPlayFile(shuffled[0]!, tracks, LIKED_SOURCE, { shuffle: true });
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto rf-scrollbar">
      <MusicLikedBanner songCount={tracks.length} totalSeconds={totalDuration} onBack={handleBack} />

      <div className="flex items-center gap-3 px-6 py-3 shrink-0">
        <button
          type="button"
          onClick={() => tracks[0] && onPlayFile(tracks[0], tracks, LIKED_SOURCE)}
          className="flex items-center gap-2 px-5 py-2 text-sm font-semibold transition-opacity hover:opacity-80"
          style={{ background: "var(--music-accent)", color: "#fff", borderRadius: 12 }}
          disabled={tracks.length === 0}
        >
          <Play size={15} fill="currentColor" /> Play
        </button>
        <button
          type="button"
          onClick={handleShuffle}
          className="flex items-center gap-2 px-5 py-2 rounded-full text-sm font-semibold border transition-colors hover:bg-white/10"
          style={{ borderColor: "var(--music-border)", color: "var(--music-text-primary)" }}
          disabled={tracks.length === 0}
        >
          <Shuffle size={15} /> Shuffle
        </button>
      </div>

      <section className="px-1 pb-4">
        {tracks.length === 0 ? (
          <p className="text-center py-8 text-sm px-6" style={{ color: "var(--music-text-muted)" }}>
            heart a track to build your liked songs playlist
          </p>
        ) : (
          tracks.map((file, i) => (
            <TrackRow
              key={file.path}
              file={file}
              index={i}
              isPlaying={playingFile?.path === file.path}
              onClick={() => onPlayFile(file, tracks, LIKED_SOURCE)}
              menuOpen={menu?.context.kind === "song" && menu.context.file.path === file.path}
              onContextMenu={(e) => setMenu({
                context: { kind: "song", file },
                x: e.clientX,
                y: e.clientY,
                onPlay: () => onPlayFile(file, tracks, LIKED_SOURCE),
              })}
            />
          ))
        )}
      </section>
      <MusicRowContextMenu menu={menu} onClose={() => setMenu(null)} />
    </div>
  );
}
