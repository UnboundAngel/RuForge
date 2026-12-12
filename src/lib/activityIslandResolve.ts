import { isMiniOwner, type ActivityOwner, type ActivityRenderState } from "@/lib/activityTypes";
import type { MediaFile } from "@/types";
import type { MainPlaybackSnapshot } from "@/context/MainPlaybackContext";
import { getMainPlaybackBridge, getMainPlaybackBridgeOwner } from "@/lib/mainPlaybackBridge";
import { isAudioOnlyPath } from "@/mediaKind";
import type { MainPlaybackBridgeOwner } from "@/playback/bridgeArbitration";
import type { ActiveTab, NavMode } from "@/store/types";

export function resolveActivityRenderState(
  activityOwner: ActivityOwner | null,
  playingFile: MediaFile | null,
): ActivityRenderState {
  if (isMiniOwner(activityOwner)) return "mini-owned";
  if (!playingFile) return "idle";
  return isAudioOnlyPath(playingFile.path) ? "main-music" : "main-video";
}

/** Main's playback bridge, only while it drives what main is showing (not a mini's session). */
export function activeMainPlaybackBridge(
  activityOwner: ActivityOwner | null,
  playingFile: MediaFile | null,
): MainPlaybackSnapshot | null {
  const bridge = getMainPlaybackBridge();
  const renderState = resolveActivityRenderState(activityOwner, playingFile);
  return bridge && bridgeOwnerMatchesRenderState(getMainPlaybackBridgeOwner(), renderState)
    ? bridge
    : null;
}

/** Active playback session exists (idle = no session). Drives island content, not visibility. */
export function resolveActivityHasSession(renderState: ActivityRenderState): boolean {
  return renderState !== "idle";
}

export function bridgeOwnerMatchesRenderState(
  owner: MainPlaybackBridgeOwner | null,
  renderState: ActivityRenderState,
): boolean {
  if (!owner) return false;
  if (renderState === "main-music") return owner === "host-audio";
  if (renderState === "main-video") return owner === "player-video";
  return false;
}

/**
 * User is away from the surface that owns playback. Drives expanded vs collapsed pill;
 * the island chrome stays mounted either way (model A).
 */
export function resolveActivityAwayFromSurface(
  renderState: ActivityRenderState,
  activeTab: ActiveTab,
  navMode: NavMode,
): boolean {
  if (renderState === "idle") return false;
  if (renderState === "mini-owned") return true;
  if (renderState === "main-music") return navMode !== "music";
  if (renderState === "main-video") return activeTab !== "player";
  return false;
}

export type ActivitySurfaceNavigation = {
  setNavMode: (mode: NavMode) => void;
  setActiveTab: (tab: ActiveTab) => void;
};

/** Return the user to the shell that owns current playback (music mode vs player tab). */
export function navigateToActivityOwningSurface(
  renderState: ActivityRenderState,
  filePath: string | null | undefined,
  nav: ActivitySurfaceNavigation,
): void {
  if (renderState === "main-music") {
    nav.setNavMode("music");
    return;
  }

  if (renderState === "mini-owned" && filePath && isAudioOnlyPath(filePath)) {
    nav.setNavMode("music");
    return;
  }

  if (renderState === "main-video") {
    nav.setNavMode("default");
    nav.setActiveTab("player");
    return;
  }

  if (renderState === "mini-owned") {
    nav.setActiveTab("player");
  }
}
