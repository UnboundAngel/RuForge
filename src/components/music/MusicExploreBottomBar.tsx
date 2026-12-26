import { useCallback, useState } from "react";
import {
  Download,
  ListMusic,
  RefreshCw,
  Link2,
  Copy,
  Loader2,
  Check,
  CheckCheck,
} from "@/components/icons/blade/icons";
import { AutoSaveCloud } from "@/components/icons/AutoSaveCloud";
import { motion, AnimatePresence } from "framer-motion";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useAutoClear } from "@/hooks/useAutoClear";
import {
  resolveMusicExplorePasteUrl,
  isMusicYouTubePlaylistUrl,
  extractYouTubePlaylistId,
} from "@/youtubeUrl";
import { cn } from "@/lib/utils";
import { RippleBtn } from "./MusicRippleButton";
import type { MusicExplorePageContext } from "@/lib/musicExplorePageContext";
import { ExploreBarFrame, ExploreBarPasteForm } from "@/components/ui/ExploreBar";
import { EXPLORE_BAR_BTN } from "@/components/ui/exploreBarBtn";
import { useExplorePlaylistDownload } from "./explore-download/useExplorePlaylistDownload";

type Props = {
  shellBlack?: boolean;
  currentUrl: string;
  pageContext: MusicExplorePageContext;
  pasteMode: boolean;
  onPickTracks: () => void;
  onActivatePaste: () => void;
  onDeactivatePaste: () => void;
  onPasteUrlReady: (url: string) => void;
  onReload: () => void;
};

function pageKindLabel(kind: MusicExplorePageContext["kind"]): string {
  switch (kind) {
    case "home": return "Home";
    case "search": return "Search";
    case "library": return "Library";
    case "playlist": return "Playlist";
    case "watch": return "Song";
    case "browse": return "Browse";
    case "artist": return "Artist";
    case "album": return "Album";
    case "channel": return "Channel";
    default: return "Explore";
  }
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function MusicExploreBottomBar({
  shellBlack = false,
  currentUrl,
  pageContext,
  pasteMode,
  onPickTracks,
  onActivatePaste,
  onDeactivatePaste,
  onPasteUrlReady,
  onReload,
}: Props) {
  const settings = useRuforgeStore((s) => s.settings);
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  const { downloadPlaylist, isPlaylistDownloading, isPlaylistInLibrary, queueActive } =
    useExplorePlaylistDownload(currentUrl, pageContext);

  const [copied, setCopied] = useState(false);
  useAutoClear(copied, setCopied, false, 1600);

  const handleDownloadPlaylist = useCallback(() => {
    const target = pageContext.actionUrl ?? currentUrl;
    const hasListId =
      Boolean(target && (isMusicYouTubePlaylistUrl(target) || extractYouTubePlaylistId(target)));

    if (hasListId && target) {
      void downloadPlaylist(target);
      return;
    }

    onPickTracks();
  }, [currentUrl, downloadPlaylist, onPickTracks, pageContext.actionUrl]);

  const copyUrl = async () => {
    if (!currentUrl) return;
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopied(true);
    } catch { /* ok */ }
  };

  const btn = EXPLORE_BAR_BTN;

  const showDownloadPlaylist =
    pageContext.kind === "playlist" || pageContext.canDownloadPlaylist;
  const showPickTracks =
    pageContext.canPickTracks && pageContext.kind !== "playlist";
  const contextLabel = pageContext.pageTitle
    ? `${pageKindLabel(pageContext.kind)} · ${pageContext.pageTitle}`
    : pageKindLabel(pageContext.kind);

  return (
    <ExploreBarFrame
      theme="music"
      label={contextLabel}
      className={shellBlack ? "bg-[color:var(--music-bg)]" : undefined}
      paste={
        pasteMode ? (
          <ExploreBarPasteForm
            theme="music"
            placeholder="music.youtube.com URL"
            resolve={resolveMusicExplorePasteUrl}
            onResolved={onPasteUrlReady}
            onCancel={onDeactivatePaste}
          />
        ) : null
      }
    >
      {showDownloadPlaylist && (
        <RippleBtn
          type="button"
          onClick={handleDownloadPlaylist}
          disabled={isPlaylistDownloading}
          className={cn(btn, "rf-music-tooltip-anchor")}
          data-tooltip={
            isPlaylistDownloading
              ? "Downloading tracks from this playlist"
              : isPlaylistInLibrary
                ? "Re-download this playlist"
                : pageContext.canDownloadPlaylist
                  ? "Download every track in this playlist"
                  : "Open the download panel for this playlist"
          }
          style={{
            color: isPlaylistInLibrary
              ? "var(--music-text-secondary)"
              : "var(--music-text-primary)",
          }}
        >
          {isPlaylistDownloading ? (
            <Loader2 size={15} className="animate-spin" style={{ color: "var(--music-accent)" }} />
          ) : isPlaylistInLibrary ? (
            <CheckCheck size={15} style={{ color: "var(--music-accent)" }} />
          ) : (
            <Download size={15} style={{ color: "var(--music-accent)" }} />
          )}
          <span>
            {isPlaylistDownloading
              ? "Playlist downloading"
              : isPlaylistInLibrary
                ? "Playlist in library"
                : `Download playlist${queueActive > 0 ? ` (${queueActive})` : ""}`}
          </span>
        </RippleBtn>
      )}

      {showPickTracks && (
        <RippleBtn
          type="button"
          onClick={onPickTracks}
          className={cn(btn, "rf-music-tooltip-anchor")}
          data-tooltip="Browse and pick tracks to download"
        >
          <ListMusic size={15} />
          <span>Pick tracks</span>
        </RippleBtn>
      )}

      {pageContext.kind === "playlist" && pageContext.canDownloadPlaylist && (
        <RippleBtn
          type="button"
          onClick={onPickTracks}
          className={cn(btn, "rf-music-tooltip-anchor")}
          data-tooltip="Choose individual tracks"
        >
          <ListMusic size={15} />
          <span>Pick individual</span>
        </RippleBtn>
      )}

      <RippleBtn
        type="button"
        onClick={onActivatePaste}
        className={cn(btn, "rf-music-tooltip-anchor")}
        data-tooltip="Paste link"
      >
        <Link2 size={15} />
        <span>Paste link</span>
      </RippleBtn>

      <RippleBtn
        type="button"
        onClick={onReload}
        className={cn(btn, "rf-music-tooltip-anchor")}
        data-tooltip="Reload page"
      >
        <RefreshCw size={15} />
        <span>Reload</span>
      </RippleBtn>

      <div className="ml-auto flex items-center gap-0.5">
        <RippleBtn
          type="button"
          onClick={() => void updateSetting("autoDownloadPlayingSongs", settings.autoDownloadPlayingSongs === false)}
          className={cn(btn, "rf-music-tooltip-anchor gap-1.5")}
          data-tooltip={settings.autoDownloadPlayingSongs !== false ? "Auto-save on — click to disable" : "Auto-save off — click to enable"}
          style={{
            color: settings.autoDownloadPlayingSongs !== false
              ? "var(--music-accent)"
              : "var(--music-text-secondary)",
          }}
        >
          <AutoSaveCloud on={settings.autoDownloadPlayingSongs !== false} size={15} />
          <span>Auto-save</span>
        </RippleBtn>

        {currentUrl && (
          <RippleBtn
            type="button"
            onClick={() => void copyUrl()}
            className={cn(btn, "rf-music-tooltip-anchor")}
            data-tooltip={copied ? "Copied!" : "Copy page URL"}
          >
            <AnimatePresence mode="wait" initial={false}>
              {copied ? (
                <motion.span
                  key="check"
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  transition={{ duration: 0.13 }}
                  style={{ display: "flex", color: "var(--music-accent)" }}
                >
                  <Check size={15} />
                </motion.span>
              ) : (
                <motion.span
                  key="copy"
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  transition={{ duration: 0.13 }}
                  style={{ display: "flex" }}
                >
                  <Copy size={15} />
                </motion.span>
              )}
            </AnimatePresence>
            <span>{copied ? "Copied" : "Copy URL"}</span>
          </RippleBtn>
        )}
      </div>
    </ExploreBarFrame>
  );
}
