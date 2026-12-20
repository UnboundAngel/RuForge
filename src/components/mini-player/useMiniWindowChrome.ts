import { useEffect } from "react";
import { getCurrentWindow, LogicalSize } from "@tauri-apps/api/window";
import { syncRuforgeAccentCss } from "@/accentCss";
import { isLinuxPlatform } from "@/platformPaths";
import { extractProminentColorFromPath, hexIsNearBlackOrWhite } from "@/prominentColor";
import type { MediaFile } from "@/types";

/** Max mini window size while browsing the in-player Video Library (no active file). */
const VIDEO_LIBRARY_MAX_WIDTH = 430;
const VIDEO_LIBRARY_MAX_HEIGHT = 275;

export function useMiniWindowChrome({
  playingFile,
  playingAudioOnly,
  coverArtSrc,
  defaultAccent,
  isSmallMode,
  ghostMode,
  ghostModeRef,
  isPinned,
  setIsHovering,
  setIsGalleryHovered,
  setIsMediaSelectorOpen,
  setShowSubtitleMenu,
}: {
  playingFile: MediaFile | null;
  playingAudioOnly: boolean;
  coverArtSrc: string | null | undefined;
  defaultAccent: string;
  isSmallMode: boolean;
  ghostMode: boolean;
  ghostModeRef: React.MutableRefObject<boolean>;
  isPinned: boolean;
  setIsHovering: (v: boolean) => void;
  setIsGalleryHovered: (v: boolean) => void;
  setIsMediaSelectorOpen: (v: boolean) => void;
  setShowSubtitleMenu: (v: boolean) => void;
}) {
  useEffect(() => {
    if (!isSmallMode && playingFile && !playingAudioOnly) return;
    if (!coverArtSrc) {
      syncRuforgeAccentCss(defaultAccent);
      return;
    }
    void extractProminentColorFromPath(coverArtSrc).then((color) => {
      const picked = color && !hexIsNearBlackOrWhite(color) ? color : defaultAccent;
      syncRuforgeAccentCss(picked);
    });
  }, [coverArtSrc, defaultAccent, isSmallMode, playingFile, playingAudioOnly]);

  useEffect(() => {
    const win = getCurrentWindow();
    win.setAlwaysOnTop(ghostMode || isPinned).catch(console.error);
  }, [isPinned, ghostMode]);

  useEffect(() => {
    getCurrentWindow().setIgnoreCursorEvents(ghostMode).catch(console.error);
    if (!ghostMode) return;
    // Mouse events stop arriving, so hover state from the click that turned ghost on would stick.
    setIsHovering(false);
    setIsGalleryHovered(false);
    setIsMediaSelectorOpen(false);
    setShowSubtitleMenu(false);
  }, [ghostMode, setIsHovering, setIsGalleryHovered, setIsMediaSelectorOpen, setShowSubtitleMenu]);

  const hasPlayingFile = Boolean(playingFile);

  useEffect(() => {
    const win = getCurrentWindow();
    let cancelled = false;
    const librarySize = new LogicalSize(
      VIDEO_LIBRARY_MAX_WIDTH,
      VIDEO_LIBRARY_MAX_HEIGHT,
    );

    const releasePlaybackWindowChrome = async () => {
      await win.setResizable(true);
      await win.setMinSize(null);
      await win.setMaxSize(null);
    };

    const applyLibraryWindowChrome = async () => {
      setIsMediaSelectorOpen(false);
      await win.setResizable(false);
      await win.setMinSize(librarySize);
      await win.setMaxSize(librarySize);
      await win.setSize(librarySize);
    };

    const enforceLibraryWindowSize = async () => {
      if (cancelled) return;
      const physical = await win.innerSize();
      const scale = await win.scaleFactor();
      const logical = physical.toLogical(scale);
      if (
        Math.abs(logical.width - VIDEO_LIBRARY_MAX_WIDTH) > 2 ||
        Math.abs(logical.height - VIDEO_LIBRARY_MAX_HEIGHT) > 2
      ) {
        await win.setSize(librarySize);
      }
    };

    if (hasPlayingFile) {
      void releasePlaybackWindowChrome().catch(console.error);
      return () => {
        cancelled = true;
      };
    }

    void applyLibraryWindowChrome()
      .then(() => enforceLibraryWindowSize())
      .catch(console.error);

    const unlistenResize = win.onResized(() => {
      void enforceLibraryWindowSize().catch(console.error);
    });

    return () => {
      cancelled = true;
      void unlistenResize.then((unlisten) => unlisten());
    };
  }, [hasPlayingFile, setIsMediaSelectorOpen]);

  // The hover raise works around WebView2; on X11 each toggle is a window-manager round trip
  // that can restack or flicker the window under the pointer.
  const raiseOnHover = !isLinuxPlatform();

  const handleMouseEnter = () => {
    setIsHovering(true);
    // Raise z-order without calling SetForegroundWindow, which sends a synthetic
    // WM_MOUSELEAVE in WebView2 that clears isHovering and hides controls.
    if (raiseOnHover) getCurrentWindow().setAlwaysOnTop(true).catch(console.error);
  };

  const handleMouseLeave = () => {
    setIsHovering(false);
    // Restore to the user's explicit pin preference when the mouse exits.
    if (raiseOnHover) getCurrentWindow().setAlwaysOnTop(ghostModeRef.current || isPinned).catch(console.error);
  };

  return { handleMouseEnter, handleMouseLeave };
}
