import { readClipboardYouTubeUrl } from "../../downloaderClipboardYoutube";
import { useRuforgeStore } from "../../store/ruforgeStore";
import { applyHeroUrl } from "../downloader/applyHeroUrl";
import { SettingsModalBtnPrimary, SettingsModalBtnSecondary } from "../settings/SettingsModalShell";

/** The library grid's empty state: the teaching one for an empty library, a plain line when a filter or search hides everything. */
export function LibraryEmptyState({ copy, filter, searching }: { copy: string; filter: string; searching: boolean }) {
  if (filter !== "all" || searching) {
    return (
      <div className="text-center space-y-2 py-36">
        <p className="text-stone-400 font-medium text-sm">{copy}</p>
        {filter !== "all" && filter !== "playlists" && (
          <p className="text-stone-600 text-xs font-medium">switch to All to browse everything</p>
        )}
      </div>
    );
  }
  return <FirstVideoEmptyState copy={copy} />;
}

/** Shown when the whole library is empty: points at the two ways to get a first video in. */
function FirstVideoEmptyState({ copy }: { copy: string }) {
  const setActiveTab = useRuforgeStore((s) => s.setActiveTab);

  const pasteLink = async () => {
    const url = await readClipboardYouTubeUrl();
    if (url) applyHeroUrl(url, "clipboard");
    else useRuforgeStore.getState().notify("Copy a YouTube link first, then try again", "info");
    setActiveTab("downloader");
  };

  return (
    <div className="flex flex-col items-center gap-8 py-36 text-center">
      <div className="space-y-2">
        <p className="text-sm font-medium text-stone-400">{copy}</p>
        <p className="text-sm font-medium text-stone-500">paste a link to start</p>
      </div>
      <div className="flex items-center gap-3">
        <SettingsModalBtnPrimary onClick={() => void pasteLink()}>Paste link</SettingsModalBtnPrimary>
        <SettingsModalBtnSecondary onClick={() => setActiveTab("explorer")}>
          Browse YouTube
        </SettingsModalBtnSecondary>
      </div>
    </div>
  );
}
