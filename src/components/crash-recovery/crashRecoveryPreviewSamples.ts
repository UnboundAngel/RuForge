import { isLinuxPlatform } from "../../platformPaths";
import type { CrashRecoveryVariant } from "./CrashRecoveryScreen";

export const CRASH_RECOVERY_PREVIEW_SAMPLES: Record<
  CrashRecoveryVariant,
  { message: string; detail: string }
> = {
  ui: {
    message: "TypeError: Cannot read properties of undefined (reading 'map')",
    detail:
      "    at MediaView (src/components/MediaView.tsx:142:18)\n    at App (src/App.tsx:1804:19)\n    at renderWithHooks (react-dom.development.js:15486:18)",
  },
  fatal: {
    message: "Out of memory",
    detail:
      `The ${isLinuxPlatform() ? "WebKitGTK" : "WebView2"} renderer process exited unexpectedly.\n\nIf this keeps happening, close other apps or lower concurrent downloads in Settings.`,
  },
};
