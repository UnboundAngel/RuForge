import { useCreatorPage } from "@/components/library/creatorPageStore";
import { useChapterSession } from "@/components/music/chapter/musicChapterSession";
import { musicPlaylistRecords } from "@/components/music/musicPlaylists";
import { flattenGalleryScanToMediaFiles } from "@/galleryScan";
import { isAudioOnlyPath } from "@/mediaKind";
import { useImportSession } from "@/playlistImport/importSessionStore";
import { useStarterProgress } from "@/lib/starterProgress";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useWatchlistStore } from "@/watchlist/watchlistStore";

export type OnboardingCondition =
  | "on-settings"
  | "on-general"
  | "discord-section-visible"
  | "discord-on"
  | "library-home-ready"
  | "music-mode"
  | "music-import-ready"
  | "music-chapter-open"
  | "follows-someone"
  | "auto-download-on"
  | "import-open"
  | "import-prompt-copied"
  | "import-review"
  | "music-playlist-made"
  | "video-library-ready"
  | "video-playlists-tab"
  | "video-playlist-open"
  | "video-playlist-reordered"
  | "video-playlist-suggested-seen";

export type OnboardingEvent =
  | "import-prompt-copied"
  | "import-saved"
  | "video-playlist-reordered"
  | "video-playlist-suggested-seen";

/** Videos on disk before the follow tip is worth showing. */
const FOLLOW_TIP_MIN_VIDEOS = 3;

const events = new Set<OnboardingEvent>();
const eventListeners = new Set<() => void>();

/** Delay so the Find more caption gets a moment on screen when the shelf was already visible. */
export const SUGGESTED_SEEN_DELAY_MS = 3000;

let shelfVisible = false;
let discordSectionVisible = false;

/** The Discord settings row reports when it is scrolled into view, so the tour finishes on arrival, not on opening General. */
export function noteDiscordSectionVisible(visible: boolean): void {
  if (discordSectionVisible === visible) return;
  discordSectionVisible = visible;
  for (const fn of eventListeners) fn();
}
let seenTimer: ReturnType<typeof setTimeout> | null = null;

export function noteOnboardingEvent(event: OnboardingEvent): void {
  if (events.has(event)) return;
  events.add(event);
  for (const fn of eventListeners) fn();
  if (event === "video-playlist-reordered" && shelfVisible && !seenTimer) {
    seenTimer = setTimeout(() => {
      seenTimer = null;
      if (shelfVisible) noteOnboardingEvent("video-playlist-suggested-seen");
    }, SUGGESTED_SEEN_DELAY_MS);
  }
}

/** The Suggested shelf reports each enter and leave; only a sighting after a reorder counts. */
export function noteSuggestedShelfVisible(visible: boolean): void {
  shelfVisible = visible;
  if (!visible && seenTimer) {
    clearTimeout(seenTimer);
    seenTimer = null;
  }
  if (visible && events.has("video-playlist-reordered")) noteOnboardingEvent("video-playlist-suggested-seen");
}

/** Test-only: forget every recorded event. */
export function resetOnboardingEventsForTest(): void {
  events.clear();
  shelfVisible = false;
  if (seenTimer) clearTimeout(seenTimer);
  seenTimer = null;
}

const videoCountCache = new WeakMap<object, number>();
const songCountCache = new WeakMap<object, number>();

function cachedCount(cache: WeakMap<object, number>, entries: object, wantAudio: boolean): number {
  let n = cache.get(entries);
  if (n === undefined) {
    n = flattenGalleryScanToMediaFiles(entries).filter((f) => isAudioOnlyPath(f.path) === wantAudio).length;
    cache.set(entries, n);
  }
  return n;
}

function downloadedVideoCount(entries: object): number {
  return cachedCount(videoCountCache, entries, false);
}

function downloadedSongCount(entries: object): number {
  return cachedCount(songCountCache, entries, true);
}

/** Songs on disk before the import tip is worth showing, unless Music has been opened twice. */
const IMPORT_TIP_MIN_SONGS = 5;
const IMPORT_TIP_MIN_MUSIC_VISITS = 2;

/** Music mode, with enough of a library or enough visits that a playlist import makes sense. */
export function musicImportReady(songs: number, musicVisits: number, inMusic: boolean): boolean {
  return inMusic && (songs >= IMPORT_TIP_MIN_SONGS || musicVisits >= IMPORT_TIP_MIN_MUSIC_VISITS);
}

export function isOnboardingConditionMet(condition: OnboardingCondition): boolean {
  const s = useRuforgeStore.getState();
  switch (condition) {
    case "on-settings":
      return s.settingsOpen;
    case "on-general":
      return s.settingsOpen && s.settingsTab === "general";
    case "discord-section-visible":
      return s.settingsOpen && s.settingsTab === "general" && discordSectionVisible;
    case "discord-on":
      return s.settings.discordPresenceEnabled === true;
    case "library-home-ready":
      return (
        !s.settingsOpen &&
        s.navMode === "default" &&
        s.activeTab === "media" &&
        s.galleryFilter === "all" &&
        !s.searchValue.trim() &&
        !useCreatorPage.getState().creator &&
        useWatchlistStore.getState().snapshot !== null &&
        downloadedVideoCount(s.entries) >= FOLLOW_TIP_MIN_VIDEOS
      );
    case "music-mode":
      return !s.settingsOpen && s.navMode === "music";
    case "music-import-ready":
      return musicImportReady(
        downloadedSongCount(s.entries),
        useStarterProgress.getState().musicVisits,
        !s.settingsOpen && s.navMode === "music",
      );
    case "music-chapter-open":
      return useChapterSession.getState().open;
    case "follows-someone":
      return (useWatchlistStore.getState().snapshot?.channels.length ?? 0) > 0;
    case "auto-download-on":
      return useWatchlistStore.getState().snapshot?.channels.some((c) => c.autoDownload) === true;
    case "import-open":
      return useImportSession.getState().open;
    case "import-prompt-copied":
      return events.has("import-prompt-copied");
    case "import-review":
      return useImportSession.getState().phase === "review";
    case "music-playlist-made":
      return events.has("import-saved") || musicPlaylistRecords(s.virtualPlaylistRecords).length > 0;
    case "video-library-ready":
      // No video minimum: the tour brings its own demo playlist when the library is empty.
      return (
        !s.settingsOpen &&
        s.navMode === "default" &&
        s.activeTab === "media" &&
        !s.searchValue.trim() &&
        !useCreatorPage.getState().creator &&
        !useCreatorPage.getState().tagId
      );
    case "video-playlists-tab":
      return (
        !s.settingsOpen &&
        s.navMode === "default" &&
        s.activeTab === "media" &&
        (s.galleryFilter === "playlists" || s.selectedPlaylist !== null)
      );
    case "video-playlist-open":
      // selectedPlaylist outlives the detail page (other tabs, creator pages), so require the page to be showing.
      return (
        !s.settingsOpen &&
        s.navMode === "default" &&
        s.activeTab === "media" &&
        !useCreatorPage.getState().creator &&
        !useCreatorPage.getState().tagId &&
        s.selectedPlaylist !== null
      );
    case "video-playlist-reordered":
    case "video-playlist-suggested-seen":
      return events.has(condition);
  }
}

/** Fires on any change that could flip a condition; callers re-check the ones they care about. */
export function subscribeOnboardingConditions(onChange: () => void): () => void {
  eventListeners.add(onChange);
  const unsubs = [
    useRuforgeStore.subscribe(onChange),
    useWatchlistStore.subscribe(onChange),
    useImportSession.subscribe(onChange),
    useCreatorPage.subscribe(onChange),
    useStarterProgress.subscribe(onChange),
    useChapterSession.subscribe(onChange),
  ];
  return () => {
    eventListeners.delete(onChange);
    for (const u of unsubs) u();
  };
}
