import {
  Download,
  AudioLines,
  Bell,
  BellRing,
  CloudDownload,
  Compass,
  Gamepad2,
  Gauge,
  Keyboard,
  LayoutGrid,
  ListVideo,
  Megaphone,
  Music,
  PackageCheck,
  Palette,
  PanelTop,
  Pencil,
  PictureInPicture2,
  Play,
  Repeat,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  AppWindow,
  type IconType,
} from "@/components/icons/blade/icons";
import type { ComponentType } from "react";
import { invoke } from "@tauri-apps/api/core";
import { revealAllGames } from "@games";
import { setNotificationPopoverOpen, setNotificationTab } from "@/notifications/notificationCenterStore";
import { openStorePage } from "@/lib/storeInstall";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { ActiveTab, SettingsTab } from "@/store/types";
import { BrandIcon } from "../icons/BrandIcon";
import { closeLibraryPage } from "../library/creatorPageStore";
import { useSystemCenterStore } from "../system-center/systemCenterStore";
import { replayWelcome } from "../welcome/welcomeStore";
import type { WhatsNewTile } from "@/lib/whatsNew";
import { AutoSaveArt, IconsArt } from "./appArt";
import { EqualizerStage } from "./EqualizerStage";
import { openRecapShow, RecapStage } from "./RecapStage";
import { revealAnchor } from "./revealAnchor";
import { SystemCenterStage } from "./SystemCenterStage";
import { GamesArt, LibraryArt, MusicArt, StoreArt } from "./tileArt";

export type AreaClip = { src: string; poster: string };
type AreaIcon = IconType | ComponentType<{ size?: number; className?: string }>;
export type StageProps = { tile: WhatsNewTile; onGo: (go: () => void) => void };
/** `stage` is the big panel the release's headline area gets beside its tiles; the first tile with one takes it. */
/** `wide` puts the stage across the top with the rest as art-led cards under it; `art` is that card's picture. */
export type Area = {
  Icon: AreaIcon;
  go?: () => void;
  cta?: string;
  clip?: AreaClip;
  stage?: ComponentType<StageProps>;
  wide?: boolean;
  art?: ComponentType;
};

// Filled marks read heavier than stroked ones, so the logo sits a touch smaller to match.
const DiscordMark = ({ size = 16, className }: { size?: number; className?: string }) => (
  <BrandIcon name="discord" size={Math.round(size * 0.9)} className={className} />
);

function toTab(tab: ActiveTab): void {
  const s = useRuforgeStore.getState();
  s.setNavMode("default");
  s.setActiveTab(tab);
}

/** Library home, where the tag shelf lives, even from inside a playlist, tag or creator page. */
function toLibrary(): void {
  toTab("media");
  closeLibraryPage();
  const s = useRuforgeStore.getState();
  s.setSelectedPlaylist(null);
  s.setGalleryFilter("all");
}

function toSettings(tab: SettingsTab, anchor?: string): void {
  const s = useRuforgeStore.getState();
  s.setSettingsTab(tab);
  s.openSettings();
  if (anchor) revealAnchor(anchor);
}

/** Starts the library pass and opens Settings > Playback, where the leveling row shows its progress. */
function measureLibrary(): void {
  const s = useRuforgeStore.getState();
  if ((s.settings.volumeLeveling ?? "dynamic") !== "off") void invoke("loudness_measure_library").catch(() => {});
  toSettings("playback", "volume-leveling");
}

function toPlaylists(): void {
  toLibrary();
  useRuforgeStore.getState().setGalleryFilter("playlists");
}

/**
 * Keyed by the lowercased `**Area**` label in release notes. Unknown areas get a plain tile.
 * Add `clip: { src, poster }` (assets in `src/assets/whats-new/`) to give a tile a preview view.
 */
export const AREAS: Record<string, Area> = {
  library: { Icon: LayoutGrid, go: toLibrary, cta: "Open library", art: LibraryArt },
  recap: { Icon: Play, go: openRecapShow, cta: "Play your recap", stage: RecapStage, wide: true },
  icons: { Icon: Palette, art: IconsArt },
  youtube: {
    Icon: CloudDownload,
    go: () => toSettings("downloads", "auto-save-videos"),
    cta: "Open Downloads settings",
    art: AutoSaveArt,
  },
  playlists: {
    Icon: ListVideo,
    go: toPlaylists,
    cta: "Open playlists",
  },
  suggested: {
    Icon: Compass,
    go: toPlaylists,
    cta: "Open playlists",
  },
  follow: {
    Icon: BellRing,
    go: () => {
      setNotificationTab("channels");
      setNotificationPopoverOpen(true);
    },
    cta: "Manage channels",
  },
  notifications: {
    Icon: Bell,
    go: () => {
      setNotificationTab("feed");
      setNotificationPopoverOpen(true);
    },
    cta: "Open notifications",
  },
  music: { Icon: Music, go: () => useRuforgeStore.getState().setNavMode("music"), cta: "Open Music", art: MusicArt },
  downloads: {
    Icon: Download,
    go: () => {
      useRuforgeStore.getState().setNavMode("default");
      useRuforgeStore.getState().openDownloader();
    },
    cta: "Open downloader",
  },
  shortcuts: { Icon: Keyboard, go: () => toSettings("shortcuts"), cta: "Open shortcuts" },
  appearance: { Icon: Palette, go: () => toSettings("appearance"), cta: "Open Appearance" },
  equalizer: {
    Icon: SlidersHorizontal,
    go: () => toSettings("playback", "equalizer"),
    cta: "Open Equalizer",
    stage: EqualizerStage,
  },
  discord: { Icon: DiscordMark, go: () => toSettings("general", "discord"), cta: "Open Discord settings" },
  explorer: { Icon: Compass, go: () => toTab("explorer"), cta: "Open YouTube" },
  "volume leveling": { Icon: AudioLines, go: measureLibrary, cta: "Even out older files" },
  "mini player": { Icon: PictureInPicture2 },
  window: { Icon: AppWindow },
  island: { Icon: PanelTop },
  "dynamic island": { Icon: PanelTop, go: () => toSettings("appearance"), cta: "Open Appearance" },
  games: {
    Icon: Gamepad2,
    go: () => {
      toTab("games");
      revealAllGames();
    },
    cta: "Open Games",
    art: GamesArt,
  },
  "from the dev": {
    Icon: Megaphone,
    go: () => {
      setNotificationTab("feed");
      setNotificationPopoverOpen(true);
    },
    cta: "Open notifications",
  },
  "smaller installer": { Icon: PackageCheck },
  "my ruforge": {
    Icon: Gauge,
    go: () => useSystemCenterStore.getState().show(),
    cta: "Open My RuForge",
    stage: SystemCenterStage,
    wide: true,
  },
  welcome: { Icon: Pencil, go: replayWelcome, cta: "Replay the welcome" },
  "microsoft store": {
    Icon: ShieldCheck,
    go: () => void openStorePage().catch(() => undefined),
    cta: "See it on the Store",
    art: StoreArt,
  },
  playback: { Icon: Repeat, go: toPlaylists, cta: "Open playlists" },
  player: { Icon: Repeat, go: toPlaylists, cta: "Open playlists" },
  settings: { Icon: SlidersHorizontal, go: () => useRuforgeStore.getState().openSettings(), cta: "Open Settings" },
};

export const FALLBACK_AREA: Area = { Icon: Sparkles };

// Relative glob so a missing or empty folder is just no clips.
const clipVideos = import.meta.glob("../../assets/whats-new/*.mp4", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;
const clipPosters = import.meta.glob("../../assets/whats-new/*-poster.webp", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

function folderClip(key: string): AreaClip | undefined {
  const slug = key.replace(/\s+/g, "-");
  const src = clipVideos[`../../assets/whats-new/${slug}.mp4`];
  const poster = clipPosters[`../../assets/whats-new/${slug}-poster.webp`];
  return src && poster ? { src, poster } : undefined;
}

// Explicit clips win; otherwise a dropped-in <key>.mp4 + <key>-poster.webp attaches itself.
for (const [key, area] of Object.entries(AREAS)) {
  area.clip ??= folderClip(key);
}
