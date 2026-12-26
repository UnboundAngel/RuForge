import { useCallback, useEffect, useRef, useState } from "react";
import { emit } from "@tauri-apps/api/event";
import { getVersion } from "@tauri-apps/api/app";
import { relaunch } from "@tauri-apps/plugin-process";
import { Update, type DownloadEvent } from "@tauri-apps/plugin-updater";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { runUpdateCheck } from "@/updaterCheck";
import type { UpdaterPhase } from "@/components/UpdaterLayers";
import { useDebugUpdaterPreview } from "@/hooks/useDebugUpdaterPreview";
import { useUpdateAvailableBridge } from "@/hooks/useUpdateAvailableBridge";
import { useBackgroundUpdateChecks } from "@/hooks/useBackgroundUpdateChecks";
import {
  buildPostInstallPayload,
  clearPendingPostInstall,
  rememberWhatsNew,
  setPendingPostInstall,
  teaserNotesFromUpdaterBody,
  verifyPendingUpdateOnBoot,
  type PostInstallPayload,
} from "@/updatePostInstall";
import {
  UPDATER_DOWNLOAD_CONNECT_MS,
  UPDATER_DOWNLOAD_STALL_MS,
  UPDATER_INSTALL_TIMEOUT_MS,
} from "@/updaterInstall";

export function useAppUpdater() {
  const notify = useRuforgeStore((s) => s.notify);
  const updateRef = useRef<Update | null>(null);
  const handleInstallRestartRef = useRef<() => Promise<void>>(async () => {});
  const [updaterPhase, setUpdaterPhase] = useState<UpdaterPhase>("idle");
  const [updaterVersion, setUpdaterVersion] = useState<string | null>(null);
  const [, setUpdaterNotes] = useState("");
  const [updaterDownloaded, setUpdaterDownloaded] = useState(0);
  const [updaterContentLength, setUpdaterContentLength] = useState<number | undefined>(undefined);
  const [updaterInstallError, setUpdaterInstallError] = useState<string | null>(null);
  const [postInstall, setPostInstall] = useState<PostInstallPayload | null>(null);
  useDebugUpdaterPreview({
    setPostInstall,
    updaterPhase,
    setUpdaterPhase,
    setUpdaterVersion,
    setUpdaterNotes,
    setUpdaterContentLength,
    setUpdaterDownloaded,
  });
  // The dialog keeps its last payload through the exit animation.
  const [postInstallShown, setPostInstallShown] = useState<PostInstallPayload | null>(null);
  if (postInstall && postInstall !== postInstallShown) setPostInstallShown(postInstall);
  const updaterTimersRef = useRef<{
    install: ReturnType<typeof setTimeout> | null;
    watchdog: ReturnType<typeof setInterval> | null;
  }>({ install: null, watchdog: null });

  const clearUpdaterTimers = useCallback(() => {
    const t = updaterTimersRef.current;
    if (t.install) clearTimeout(t.install);
    if (t.watchdog) clearInterval(t.watchdog);
    updaterTimersRef.current = { install: null, watchdog: null };
  }, []);

  const applyAvailableUpdate = useCallback((next: Update) => {
    if (updateRef.current) {
      void updateRef.current.close().catch(() => {});
    }
    updateRef.current = next;
    setUpdaterVersion(next.version);
    setUpdaterNotes(teaserNotesFromUpdaterBody(next.body ?? ""));
    setUpdaterPhase("available");
  }, []);

  const performUpdateCheck = useCallback(
    async (userInitiated: boolean) => {
      if (userInitiated) {
        await emit("ruforge-updater-check-status", { busy: true });
      }
      const result = await runUpdateCheck();
      if (userInitiated) {
        await emit("ruforge-updater-check-status", { busy: false });
      }
      if (result.kind === "available") {
        applyAvailableUpdate(result.update);
        if (userInitiated) {
          notify(`Update v${result.version} found. Downloading…`);
          await handleInstallRestartRef.current();
        }
        return result.kind;
      }
      if (result.kind === "up-to-date" || result.kind === "store") {
        if (userInitiated) {
          notify(result.note);
        }
        return result.kind;
      }
      if (userInitiated) {
        notify(
          `Couldn't check for updates: ${result.message}. Try again later or install from GitHub Releases.`,
          "error",
        );
      } else {
        console.error("Update check failed", result.message);
      }
      return result.kind;
    },
    [applyAvailableUpdate, notify],
  );

  const handleInstallRestart = useCallback(async () => {
    const u = updateRef.current;
    if (!u) return;
    clearUpdaterTimers();
    setUpdaterDownloaded(0);
    setUpdaterContentLength(undefined);
    setUpdaterInstallError(null);
    setUpdaterPhase("downloading");
    setPendingPostInstall(buildPostInstallPayload(u.version, u.body ?? ""));

    let installHandoffStarted = false;
    let downloadStarted = false;
    let lastProgressMs = Date.now();
    const startedMs = Date.now();
    let lifecycleTerminal = false;

    const failUpdate = (message: string) => {
      if (lifecycleTerminal) return;
      lifecycleTerminal = true;
      clearUpdaterTimers();
      void u.close().catch(() => {});
      clearPendingPostInstall();
      setUpdaterInstallError(message);
      setUpdaterPhase("failed");
      notify(message, "error");
    };

    const restartAfterUpdateHandoff = async () => {
      if (lifecycleTerminal) return;
      lifecycleTerminal = true;
      clearUpdaterTimers();
      try {
        await relaunch();
      } catch (e) {
        console.error(e);
        lifecycleTerminal = false;
        failUpdate(
          "RuForge could not restart to verify the update. Close the app and reopen it, or install from GitHub Releases.",
        );
      }
    };

    updaterTimersRef.current.watchdog = setInterval(() => {
      if (installHandoffStarted) return;
      const now = Date.now();
      if (!downloadStarted && now - startedMs > UPDATER_DOWNLOAD_CONNECT_MS) {
        failUpdate(
          "Update download did not start. Check your connection, or install from GitHub Releases.",
        );
        return;
      }
      if (downloadStarted && now - lastProgressMs > UPDATER_DOWNLOAD_STALL_MS) {
        failUpdate(
          "Update download stalled. Check your connection, or install from GitHub Releases.",
        );
      }
    }, 5000);

    try {
      await u.downloadAndInstall((event: DownloadEvent) => {
        if (event.event === "Started") {
          downloadStarted = true;
          lastProgressMs = Date.now();
          setUpdaterContentLength(event.data.contentLength);
        } else if (event.event === "Progress") {
          lastProgressMs = Date.now();
          setUpdaterDownloaded((d) => d + event.data.chunkLength);
        } else if (event.event === "Finished") {
          installHandoffStarted = true;
          clearUpdaterTimers();
          setUpdaterPhase("installing");
          updaterTimersRef.current.install = setTimeout(() => {
            failUpdate(
              "Update install timed out. Download the latest build from GitHub Releases.",
            );
          }, UPDATER_INSTALL_TIMEOUT_MS);
        }
      });
      if (!installHandoffStarted) {
        failUpdate(
          "Update did not complete. Check your connection, or install the latest build from GitHub Releases.",
        );
        return;
      }
      await restartAfterUpdateHandoff();
    } catch (e) {
      console.error(e);
      const message = installHandoffStarted
        ? "Update handoff failed after download. Download the latest build from GitHub Releases."
        : "Update failed. Check your connection, or install the latest build from GitHub Releases.";
      failUpdate(message);
    }
  }, [notify, clearUpdaterTimers]);
  handleInstallRestartRef.current = handleInstallRestart;

  useUpdateAvailableBridge(updaterPhase, updaterVersion, () => void handleInstallRestartRef.current());

  const performUpdateCheckRef = useRef(performUpdateCheck);
  performUpdateCheckRef.current = performUpdateCheck;

  useBackgroundUpdateChecks(updaterPhase, () => performUpdateCheckRef.current(false));

  useEffect(() => {
    void (async () => {
      const result = await verifyPendingUpdateOnBoot(getVersion);
      if (result.status === "verified") {
        rememberWhatsNew(result.payload);
        setPostInstall(result.payload);
      }
    })();
  }, []);

  const dismissFailedUpdate = () => {
    clearUpdaterTimers();
    setUpdaterInstallError(null);
    setUpdaterPhase("available");
  };

  return {
    updaterPhase,
    updaterVersion,
    updaterDownloaded,
    updaterContentLength,
    updaterInstallError,
    postInstall,
    postInstallShown,
    setPostInstall,
    performUpdateCheckRef,
    handleInstallRestart,
    dismissFailedUpdate,
  };
}
