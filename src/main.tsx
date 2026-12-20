import "./frameGuard";
import { installDevConsoleMirror } from "./lib/devConsoleMirror";
import { installMotionFrameGuard } from "./lib/motionFrameGuard";
import { installDropNavigationGuard } from "./lib/dropNavigationGuard";
import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import App from "./App";
import { RecordingMode } from "./components/recording-mode";
import IslandOverlayApp from "./IslandOverlayApp";
import DragCardApp from "./components/drag-card/DragCardApp";
import NotifyOverlayApp from "./NotifyOverlayApp";
import RadialNavOverlayApp from "./RadialNavOverlayApp";
import TooltipOverlayApp from "./TooltipOverlayApp";
import RootErrorBoundary from "./components/RootErrorBoundary";
import {
  gamesWindowLabelFromDocument,
  renderGamesWindow,
} from "@games";
import { isNotifyOverlayDocument, NOTIFY_OVERLAY_QUERY } from "./lib/notifyOverlayEvents";
import {
  isRadialNavOverlayDocument,
  RADIAL_NAV_OVERLAY_QUERY,
} from "./lib/radialNavOverlayEvents";
import { isTooltipOverlayDocument, TOOLTIP_OVERLAY_QUERY } from "./lib/tooltipOverlayEvents";
import { clearRuforgeNotificationDismissTimers, useRuforgeStore } from "./store/ruforgeStore";
import { hydrateSettingsFromFile } from "./store/settingsFileSync";
import {
  dismissBootSplash,
  hideBootSplashImmediate,
  isBootSplashSkipped,
  syncBootNavMode,
} from "./lib/bootSplash";
import { initMediaSrc } from "./lib/mediaSrc";
import { syncMainWindowTransparentFrame } from "./lib/mainWindowFrame";
import { installExternalLinkClicks } from "./lib/openExternal";
import { syncRuforgeAccentCss } from "./accentCss";
import { loadMergedSettings } from "./store/types";
import { warnIfWebkitOutdated } from "./lib/webkitFeatureCheck";
import { startEqualizerSync } from "./playback/equalizer/eqSync";
import "./index.css";
import "./styles/window-frame.css";
import "./styles/find-highlight.css";
import "./styles/lucide-flat.css";

installDevConsoleMirror();
installMotionFrameGuard();
installDropNavigationGuard();
startEqualizerSync();
window.addEventListener("beforeunload", clearRuforgeNotificationDismissTimers);

// No native webview menu; surfaces that want one render a house menu. Text fields keep
// cut/copy/paste until they get a custom menu, and Shift still reaches Inspect in dev.
window.addEventListener("contextmenu", (e) => {
  if (import.meta.env.DEV && e.shiftKey) return;
  const target = e.target as HTMLElement | null;
  if (target?.closest("input, textarea, [contenteditable=''], [contenteditable='true']")) return;
  e.preventDefault();
});
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    clearRuforgeNotificationDismissTimers();
  });
}

const rootEl = document.getElementById("root") as HTMLElement;
const gamesLabel = gamesWindowLabelFromDocument();
// Child-webview overlays report `main` as their window label, so their query picks the tree.
const OVERLAY_DOCUMENTS: [() => boolean, string][] = [
  [isRadialNavOverlayDocument, RADIAL_NAV_OVERLAY_QUERY],
  [isNotifyOverlayDocument, NOTIFY_OVERLAY_QUERY],
  [isTooltipOverlayDocument, TOOLTIP_OVERLAY_QUERY],
];
const label = OVERLAY_DOCUMENTS.find(([matches]) => matches())?.[1]
  ?? gamesLabel
  ?? getCurrentWindow().label;

syncBootNavMode();
// Before first render: the crash screen can mount before App's accent effect ever runs.
syncRuforgeAccentCss(loadMergedSettings().accentColor);

if (label !== "main") {
  hideBootSplashImmediate();
}

if (label === "main") {
  installExternalLinkClicks();
  syncMainWindowTransparentFrame(true);
  // After the boot splash, or the toast would time out before anyone sees it.
  window.setTimeout(() => void warnIfWebkitOutdated(), 3000);
}

// React dev builds log a performance.measure per component render and the browser never
// evicts them; an hour of video playback piled up millions and froze the webview at 12 GB.
if (import.meta.env.DEV) {
  window.setInterval(() => performance.clearMeasures(), 10_000);
}

if (import.meta.env.DEV && label === "main") {
  void import("./devScreenshotFrame").then(({ installDevScreenshotFrame }) => {
    installDevScreenshotFrame();
  });
  void import("./devExportBundle").then(({ installDevExportBundleTest }) => {
    installDevExportBundleTest();
  });
}

/** The app-data settings file is the truth; localStorage is a cache that can be wiped or differ per origin. */
async function syncSettingsFile(): Promise<void> {
  if (label !== "main") return;
  if (await hydrateSettingsFromFile()) {
    await useRuforgeStore.persist.rehydrate();
    syncRuforgeAccentCss(loadMergedSettings().accentColor);
  }
}

function removeBootDragStrip(): void {
  document.getElementById("rf-boot-drag")?.remove();
}

const OVERLAY_WINDOWS: Record<string, () => React.ReactElement> = {
  island: () => <IslandOverlayApp />,
  "drag-card": () => <DragCardApp />,
  [RADIAL_NAV_OVERLAY_QUERY]: () => <RadialNavOverlayApp />,
  [NOTIFY_OVERLAY_QUERY]: () => <NotifyOverlayApp />,
  [TOOLTIP_OVERLAY_QUERY]: () => <TooltipOverlayApp />,
};

function windowTree(): React.ReactNode {
  const overlay = OVERLAY_WINDOWS[label];
  if (overlay) return overlay();
  return (
    renderGamesWindow(label) ?? (
      <>
        <App />
        <RecordingMode />
      </>
    )
  );
}

function renderRoot(): void {
  const tree = windowTree();

  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <RootErrorBoundary>{tree}</RootErrorBoundary>
    </React.StrictMode>,
  );
  // From here RootErrorBoundary owns failures; index.html stops drawing its own recovery screen.
  window.__rfBootOk?.();

  // Two frames so React's title bar is committed before the boot strip stops catching drags.
  requestAnimationFrame(() => {
    requestAnimationFrame(removeBootDragStrip);
  });

  if (label === "main" && !isBootSplashSkipped()) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        dismissBootSplash();
      });
    });
  }
}

// Media elements need the loopback port on Linux before their first src is set.
void Promise.all([syncSettingsFile(), initMediaSrc()]).then(renderRoot, renderRoot);
