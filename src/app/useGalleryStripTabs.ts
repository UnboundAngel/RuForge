import { useCallback } from "react";
import { useGamesAppShell } from "@games";
import { formatChord } from "@/lib/hotkeys";
import { useRuforgeStore, type ActiveTab } from "@/store/ruforgeStore";
import { useLibraryPageStripTabs } from "@/components/library/creatorPageStore";

const GALLERY_FILTER_TABS = [
  { id: "all", label: "All" },
  { id: "playlists", label: "Playlists" },
  { id: "in-progress", label: "In Progress" },
  { id: "watched", label: "Watched" },
] as const;

export function useGalleryStripTabs(onMain: boolean, activeTab: ActiveTab) {
  const settings = useRuforgeStore((s) => s.settings);
  const galleryFilter = useRuforgeStore((s) => s.galleryFilter);
  const setGalleryFilter = useRuforgeStore((s) => s.setGalleryFilter);
  const notify = useRuforgeStore((s) => s.notify);
  const pageStripTabs = useLibraryPageStripTabs();
  const reportGamesTakenChords = useCallback(
    (chords: string[]) => {
      const names = chords.map(formatChord).join(", ");
      notify(`Another app already uses ${names}, so RuForge can't listen for it system-wide.`, "warning");
    },
    [notify],
  );
  const { gamesStrip, gamesStripTabs, closeGamePage } = useGamesAppShell({
    onMain,
    settings,
    notify,
    activeTab,
    reportTakenChords: reportGamesTakenChords,
  });
  const stripTabs =
    gamesStrip && gamesStripTabs
      ? gamesStripTabs
      : (pageStripTabs ??
        GALLERY_FILTER_TABS.map(({ id, label }) => ({
          id,
          label,
          count: undefined,
          active: galleryFilter === id,
          pick: () => setGalleryFilter(id),
        })));

  return { gamesStrip, closeGamePage, stripTabs, hasPageStrip: Boolean(pageStripTabs) };
}
