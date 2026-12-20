import { showTip } from "@/components/tips/tipStore";
import type { StarterQuestId } from "@/lib/starterProgress";
import { installTools } from "@/lib/toolsInstallFlow";
import { useRuforgeStore } from "@/store/ruforgeStore";

/** On the library's New playlist button and Music's create button; whichever is on screen gets the trail. */
const NEW_PLAYLIST_ANCHOR = "new-playlist";

/** Music renders its create button twice (wide and collapsed nav); only the one on screen has a size. */
function pressAnchor(anchor: string): void {
  const all = document.querySelectorAll<HTMLElement>(`[data-tip-anchor="${anchor}"]`);
  [...all].find((el) => el.getBoundingClientRect().width > 0)?.click();
}

function clearOverlays(): void {
  const st = useRuforgeStore.getState();
  st.closeSettings();
  st.closeDownloader();
}

/** Takes the user to where playlists are made and inks over to the button, rather than making one behind their back. */
function showWherePlaylistsStart(): void {
  clearOverlays();
  const st = useRuforgeStore.getState();
  if (st.navMode !== "music") {
    st.setSelectedPlaylist(null);
    st.setActiveTab("media");
    st.setGalleryFilter("playlists");
  }
  showTip({
    id: "quest-playlist",
    message: "Your playlists start here. Make one and drop a few videos in.",
    emphasis: "start here",
    anchor: NEW_PLAYLIST_ANCHOR,
    action: { label: "Make one", run: () => pressAnchor(NEW_PLAYLIST_ANCHOR) },
    dismissLabel: "Later",
  });
}

/** What clicking a Getting started step does: the step itself where it is one action, else the way there. */
export const QUEST_ACTIONS: Record<StarterQuestId, { hint: string; run: () => void }> = {
  tools: { hint: "Get them", run: () => void installTools() },
  "first-download": {
    hint: "Paste a link",
    run: () => {
      useRuforgeStore.getState().closeSettings();
      useRuforgeStore.getState().openDownloader();
    },
  },
  "music-listen": {
    hint: "Open Music",
    run: () => {
      clearOverlays();
      useRuforgeStore.getState().setNavMode("music");
    },
  },
  playlist: { hint: "Show me", run: showWherePlaylistsStart },
};
