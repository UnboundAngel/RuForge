import { AnimatePresence, motion } from "framer-motion";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { MusicView } from "@/store/types";
import { MusicHomeView } from "../MusicHomeView";
import { MusicExploreView } from "../MusicExploreView";
import { MusicLibraryView } from "../MusicLibraryView";
import { MusicArtistView } from "../MusicArtistView";
import { MusicAlbumView } from "../MusicAlbumView";
import { MusicLikedView } from "../MusicLikedView";
import { MusicPlaylistView } from "../MusicPlaylistView";
import { MusicTrackView } from "../MusicTrackView";
import { MusicProfileView } from "../MusicProfileView";
import { MusicProfileSubpage } from "../MusicProfileSubpage";
import { useMusicDetailSwapKey } from "../useMusicDetailSwapKey";
import type { useMusicPlayHandlers } from "./useMusicPlayHandlers";
import type { useMusicShellListenData } from "./useMusicShellListenData";

type Props = {
  playerExpanded: boolean;
  activeView: MusicView;
  onPlayFile: ReturnType<typeof useMusicPlayHandlers>["handlePlayFile"];
  onSearchYoutubeMusic: (query: string) => void;
  historyEntries: ReturnType<typeof useMusicShellListenData>["historyEntries"];
  activeTrackMeta: ReturnType<typeof useMusicShellListenData>["activeTrackMeta"];
  activeTrackStats: ReturnType<typeof useMusicShellListenData>["activeTrackStats"];
  rightPanelOpen: boolean;
};

export function MusicDetailSwitch({
  playerExpanded,
  activeView,
  onPlayFile,
  onSearchYoutubeMusic,
  historyEntries,
  activeTrackMeta,
  activeTrackStats,
  rightPanelOpen,
}: Props) {
  const musicDetail = useRuforgeStore((s) => s.musicDetail);
  const openMusicArtist = useRuforgeStore((s) => s.openMusicArtist);
  const openMusicAlbum = useRuforgeStore((s) => s.openMusicAlbum);
  const closeMusicDetail = useRuforgeStore((s) => s.closeMusicDetail);
  const detailSwapKey = useMusicDetailSwapKey();

  return (
    <AnimatePresence mode="wait" key={detailSwapKey}>
      {playerExpanded ? null : musicDetail?.kind === "artist" ? (
        <motion.div key={`artist-${musicDetail.key}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="absolute inset-0">
          <MusicArtistView
            artistKey={musicDetail.key}
            onPlayFile={onPlayFile}
            onOpenAlbum={(albumKey) => openMusicAlbum(musicDetail.key, albumKey)}
            onBack={closeMusicDetail}
          />
        </motion.div>
      ) : musicDetail?.kind === "album" ? (
        <motion.div key={`album-${musicDetail.key}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="absolute inset-0">
          <MusicAlbumView
            artistKey={musicDetail.artistKey}
            albumKey={musicDetail.key}
            onPlayFile={onPlayFile}
            onOpenArtist={openMusicArtist}
            onBack={closeMusicDetail}
          />
        </motion.div>
      ) : musicDetail?.kind === "liked" ? (
        <motion.div key="liked" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="absolute inset-0">
          <MusicLikedView
            onPlayFile={onPlayFile}
            onBack={closeMusicDetail}
          />
        </motion.div>
      ) : musicDetail?.kind === "playlist" ? (
        <motion.div key={`playlist-${musicDetail.id}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="absolute inset-0">
          <MusicPlaylistView
            playlistId={musicDetail.id}
            onPlayFile={onPlayFile}
            onBack={closeMusicDetail}
          />
        </motion.div>
      ) : musicDetail?.kind === "song" ? (
        <motion.div key={`song-${musicDetail.path}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="absolute inset-0">
          <MusicTrackView
            path={musicDetail.path}
            onPlayFile={onPlayFile}
            onOpenArtist={openMusicArtist}
            onOpenAlbum={openMusicAlbum}
            onBack={closeMusicDetail}
            meta={activeTrackMeta ?? undefined}
            listenStats={activeTrackStats ?? undefined}
          />
        </motion.div>
      ) : musicDetail?.kind === "profile" ? (
        <motion.div key="profile" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="absolute inset-0 overflow-y-auto overflow-x-hidden rf-scrollbar">
          <MusicProfileView onBack={closeMusicDetail} />
        </motion.div>
      ) : musicDetail?.kind === "stats" || musicDetail?.kind === "achievements" ? (
        <motion.div key={musicDetail.kind} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="absolute inset-0 overflow-y-auto overflow-x-hidden rf-scrollbar">
          <MusicProfileSubpage kind={musicDetail.kind} onBack={closeMusicDetail} />
        </motion.div>
      ) : activeView === "home" ? (
        <motion.div key="home" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="absolute inset-0 overflow-hidden">
          <MusicHomeView
            onPlayFile={onPlayFile}
            onOpenArtist={openMusicArtist}
            onOpenAlbum={openMusicAlbum}
            onSearchYoutubeMusic={onSearchYoutubeMusic}
            historyEntries={historyEntries}
            reserveRightMiniPanel={!rightPanelOpen}
          />
        </motion.div>
      ) : activeView === "explore" ? (
        // The native webview hides at once and this placeholder is empty, so a fading exit is only dead air before the next view.
        <motion.div key="explore" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0 } }} transition={{ duration: 0.15 }} className="absolute inset-0 pointer-events-none">
          <MusicExploreView />
        </motion.div>
      ) : (
        <motion.div key="library" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="absolute inset-0 overflow-y-auto overflow-x-hidden rf-scrollbar">
          <MusicLibraryView
            onPlayFile={onPlayFile}
            onOpenArtist={openMusicArtist}
            onOpenAlbum={openMusicAlbum}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
