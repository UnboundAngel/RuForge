import {
  ArrowDownToLine,
  AudioLines,
  Bell,
  BellRing,
  Compass,
  Gamepad2,
  Keyboard,
  LayoutGrid,
  ListVideo,
  Megaphone,
  Music,
  PackageCheck,
  Palette,
  PanelTop,
  PictureInPicture2,
  Repeat,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  AppWindow,
  type LucideIcon,
} from "lucide-react";
import type { ComponentType } from "react";
import { invoke } from "@tauri-apps/api/core";
import { setNotificationPopoverOpen, setNotificationTab } from "@/notifications/notificationCenterStore";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { SettingsTab } from "@/store/types";
import { BrandIcon } from "../icons/BrandIcon";
import { revealAnchor } from "./revealAnchor";

export type AreaClip = { src: string; poster: string };
type AreaIcon = LucideIcon | ComponentType<{ size?: number; className?: string }>;
export type Area = { Icon: AreaIcon; go?: () => void; cta?: string; clip?: AreaClip };

// Filled marks read heavier than stroked ones, so the logo sits a touch smaller to match.
const DiscordMark = ({ size = 16, className }: { size?: number; className?: string }) => (
  <BrandIcon name="discord" size={Math.round(size * 0.9)} className={className} />
);

function toLibrary(): void {
  const s = useRuforgeStore.getState();
  s.setNavMode("default");
  s.setActiveTab("media");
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

function toExplorer(): void {
  const s = useRuforgeStore.getState();
  s.setNavMode("default");
  s.setActiveTab("explorer");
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
  library: { Icon: LayoutGrid, go: toLibrary, cta: "Open library" },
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
  music: { Icon: Music, go: () => useRuforgeStore.getState().setNavMode("music"), cta: "Open Music" },
  downloads: {
    Icon: ArrowDownToLine,
    go: () => {
      useRuforgeStore.getState().setNavMode("default");
      useRuforgeStore.getState().openDownloader();
    },
    cta: "Open downloader",
  },
  shortcuts: { Icon: Keyboard, go: () => toSettings("shortcuts"), cta: "Open shortcuts" },
  appearance: { Icon: Palette, go: () => toSettings("appearance"), cta: "Open Appearance" },
  equalizer: { Icon: SlidersHorizontal, go: () => toSettings("playback", "equalizer"), cta: "Open Equalizer" },
  discord: { Icon: DiscordMark, go: () => toSettings("general", "discord"), cta: "Open Discord settings" },
  explorer: { Icon: Compass, go: toExplorer, cta: "Open YouTube" },
  "volume leveling": { Icon: AudioLines, go: measureLibrary, cta: "Even out older files" },
  "mini player": { Icon: PictureInPicture2 },
  window: { Icon: AppWindow },
  island: { Icon: PanelTop },
  "dynamic island": { Icon: PanelTop, go: () => toSettings("appearance"), cta: "Open Appearance" },
  games: { Icon: Gamepad2 },
  "from the dev": {
    Icon: Megaphone,
    go: () => {
      setNotificationTab("feed");
      setNotificationPopoverOpen(true);
    },
    cta: "Open notifications",
  },
  "smaller installer": { Icon: PackageCheck },
  playback: { Icon: Repeat, go: toPlaylists, cta: "Open playlists" },
  player: { Icon: Repeat, go: toPlaylists, cta: "Open playlists" },
  settings: { Icon: Settings2, go: () => useRuforgeStore.getState().openSettings(), cta: "Open Settings" },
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
