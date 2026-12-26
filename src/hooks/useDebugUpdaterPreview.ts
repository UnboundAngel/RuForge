import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import type { UpdaterPhase } from "@/components/UpdaterLayers";
import {
  loadDraftRelease,
  MOCK_POST_INSTALL_JSON,
  MOCK_POST_INSTALL_VERSION,
  type DraftRelease,
} from "@/lib/releaseNotesPreview";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useUpdateAvailableStore } from "@/store/updateAvailableStore";
import {
  buildPostInstallPayload,
  teaserNotesFromUpdaterBody,
  type PostInstallPayload,
} from "@/updatePostInstall";

type Setters = {
  setPostInstall: (p: PostInstallPayload) => void;
  updaterPhase: UpdaterPhase;
  setUpdaterPhase: (p: UpdaterPhase) => void;
  setUpdaterVersion: (v: string) => void;
  setUpdaterNotes: (v: string) => void;
  setUpdaterContentLength: (v: number) => void;
  setUpdaterDownloaded: (v: number) => void;
};

const debugOn = () => useRuforgeStore.getState().settings.showDebuggingSettings === true;

const postInstallOf = (d: DraftRelease | null) =>
  buildPostInstallPayload(d?.version ?? MOCK_POST_INSTALL_VERSION, d?.body ?? MOCK_POST_INSTALL_JSON);

/**
 * Settings > Debugging updater and What's New previews. In DEV they use the newest
 * `docs/agents/release/notes-*.json` draft. Returns the draft's teaser while the
 * debug cycle sits on the available phase.
 */
export function useDebugUpdaterPreview(s: Setters): string | null {
  const [draftNotes, setDraftNotes] = useState<string | null>(null);
  const draftRef = useRef<DraftRelease | null>(null);
  const setters = useRef(s);
  setters.current = s;

  useEffect(() => {
    const cycleUpdater = (draft: DraftRelease | null) => {
      if (!debugOn()) return;
      const x = setters.current;
      // Not a state updater function: these branches set other state, which React forbids inside one.
      const step = (current: UpdaterPhase): UpdaterPhase => {
        if (current === "idle") {
          draftRef.current = draft;
          const v = draft?.version ?? "9.9.9";
          x.setUpdaterVersion(v);
          setDraftNotes(draft ? teaserNotesFromUpdaterBody(draft.body) : null);
          x.setUpdaterNotes("### Mock Release Notes\n- Polished UI & Transitions\n- Enhanced accent color integration\n- Fixed subtitle ghosting bug\n- Improved MiniPlayer sizing logic");
          useUpdateAvailableStore.setState({ previewVersion: v });
          return "available";
        }
        if (current === "available") {
          x.setUpdaterContentLength(1000);
          x.setUpdaterDownloaded(450);
          return "downloading";
        }
        if (current === "downloading") return "installing";
        if (current === "installing") {
          x.setPostInstall(postInstallOf(draftRef.current));
          setDraftNotes(null);
        }
        useUpdateAvailableStore.setState({ previewVersion: null });
        return "idle";
      };
      x.setUpdaterPhase(step(x.updaterPhase));
    };
    // Both rows prefer the newest notes draft (DEV only) and fall back to the sample notes.
    const unlisteners = [
      listen("debug-preview-whats-new", () => {
        if (!debugOn()) return;
        void loadDraftRelease().then((d) => setters.current.setPostInstall(postInstallOf(d)));
      }),
      listen("debug-cycle-updater", () => {
        void loadDraftRelease().then(cycleUpdater);
      }),
    ];
    return () => unlisteners.forEach((u) => void u.then((f) => f()));
  }, []);

  return draftNotes;
}
