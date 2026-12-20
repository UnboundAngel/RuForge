import type { Ref } from "react";
import { AnimatePresence, motion } from "motion/react";
import { GamesView } from "@games";
import { useRuforgeStore, type ActiveTab } from "@/store/ruforgeStore";
import { isAudioOnlyPath } from "@/mediaKind";
import { navShellFadeTransition, pageFadeTransition } from "@/lib/overlayMotion";
import { PlayerView, type PlayerViewHandle } from "@/components/PlayerView";
import { MediaView } from "@/components/MediaView";
import { PlaylistDetailView } from "@/components/PlaylistDetailView";

interface MainTabPagesProps {
  activeTab: ActiveTab;
  playerViewRef: Ref<PlayerViewHandle>;
}

export function MainTabPages({ activeTab, playerViewRef }: MainTabPagesProps) {
  const playingFile = useRuforgeStore((s) => s.playingFile);
  const setActiveTab = useRuforgeStore((s) => s.setActiveTab);
  const selectedPlaylist = useRuforgeStore((s) => s.selectedPlaylist);
  const setSelectedPlaylist = useRuforgeStore((s) => s.setSelectedPlaylist);

  return (
    <AnimatePresence mode="wait">
      {activeTab === "explorer" && (
        <motion.div
          key="explorer"
          className="absolute inset-0 min-h-0 bg-[color:var(--rf-well)]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: navShellFadeTransition }}
          transition={pageFadeTransition}
          aria-hidden
        />
      )}
      {activeTab === "media" && (
        selectedPlaylist ? (
          <PlaylistDetailView
            key={`playlist-${selectedPlaylist.path}`}
            playlist={selectedPlaylist}
            onBack={() => setSelectedPlaylist(null)}
          />
        ) : (
          <MediaView
            key="media"
            onPlaylistClick={(p) => setSelectedPlaylist(p)}
          />
        )
      )}
      {activeTab === "games" && <GamesView key="games" />}
      {activeTab === "player" && playingFile && isAudioOnlyPath(playingFile.path) && (
        <PlayerView
          ref={playerViewRef}
          key={`player-${playingFile.path}`}
          onBack={() => setActiveTab(useRuforgeStore.getState().browseTab)}
        />
      )}
    </AnimatePresence>
  );
}
