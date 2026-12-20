import { useEffect, useState, type RefObject } from "react";
import { listen } from "@tauri-apps/api/event";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { CrashRecoveryVariant } from "@/components/crash-recovery/CrashRecoveryScreen";
import { resolveActiveOnboardingSteps } from "@/components/onboarding/onboardingFlowLogic";
import { whatsNewToShow } from "@/lib/releaseNotes";
import { listenPrivateState } from "@/lib/privateMailbox";
import { applyActivityHandoffSync } from "@/lib/trustedMediaFile";
import type { ActivityHandoffSyncPayload, ActivityMiniTeardownPayload } from "@/lib/activityTypes";
import { openWelcomePreview } from "@/components/welcome/welcomeStore";
import { showBootSplashPreview } from "@/lib/bootSplash";
import {
  prepareFeaturePreview,
  registerDiscordOnboardingPreview,
  registerPlaylistsOnboardingPreview,
  registerReplayOnboardingPreview,
} from "@/lib/onboardingDebugPreview";
import { setOnboardingReplay, TIPS_RESTORED_EVENT } from "@/lib/onboardingSteps";
import type { PostInstallPayload } from "@/updatePostInstall";

interface AppEventListenerParams {
  postInstall: PostInstallPayload | null;
  setPostInstall: (payload: PostInstallPayload | null) => void;
  performUpdateCheckRef: RefObject<(userInitiated: boolean) => Promise<unknown>>;
}

/** Tauri-event and debug-menu listeners that drive onboarding, crash previews and the what's-new dialog. */
export function useAppEventListeners({
  postInstall,
  setPostInstall,
  performUpdateCheckRef,
}: AppEventListenerParams) {
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingNonce, setOnboardingNonce] = useState(0);
  const [crashRecoveryPreview, setCrashRecoveryPreview] =
    useState<CrashRecoveryVariant | null>(null);

  useEffect(() => {
    if (postInstall) return;
    const steps = resolveActiveOnboardingSteps();
    if (steps.length > 0) setOnboardingOpen(true);
  }, [postInstall]);

  // Tauri event listeners
  useEffect(() => {
    const unlistenStop = listen<string>("stop-playback", (event) => {
      if (event.payload === "main-app") return;
      const st = useRuforgeStore.getState();
      if (st.activityOwner === "music-mini") return;
      if (event.payload === "mini-player") {
        useRuforgeStore.setState((s) => ({
          playingFile: null,
          musicQueueSource: null,
          activeTab: s.activeTab === "player" ? s.browseTab : s.activeTab,
        }));
        return;
      }
      useRuforgeStore.getState().stopPlayback();
    });

    const unlistenMiniTeardown = listen<ActivityMiniTeardownPayload>(
      "activity-mini-teardown",
      (event) => {
        const st = useRuforgeStore.getState();
        if (st.activityOwner === event.payload.surface) {
          st.clearActivityHandoff();
        }
      },
    );

    const unlistenHandoffSync = listenPrivateState<ActivityHandoffSyncPayload | null>(
      "activity-handoff",
      "activity-handoff-sync",
      applyActivityHandoffSync,
    );

    const unlistenManualUpdaterCheck = listen("ruforge-check-updater", () => {
      void performUpdateCheckRef.current(true);
    });

    const startReplayOnboarding = () => {
      if (useRuforgeStore.getState().settings.showDebuggingSettings !== true) return;
      setOnboardingReplay(true);
      openWelcomePreview();
      setOnboardingNonce((n) => n + 1);
      setOnboardingOpen(true);
    };

    const openFeaturePreview = (kind: "discord" | "playlists") => {
      if (!prepareFeaturePreview(kind)) return;
      setOnboardingNonce((n) => n + 1);
      setOnboardingOpen(true);
    };
    const startDiscordOnboardingPreview = () => openFeaturePreview("discord");

    const unlistenDebugOnboarding = listen("debug-replay-onboarding", startReplayOnboarding);
    const unlistenDebugDiscordOnboarding = listen(
      "debug-preview-discord-onboarding",
      startDiscordOnboardingPreview,
    );
    const unregisterReplayPreview = registerReplayOnboardingPreview(startReplayOnboarding);
    const unregisterDiscordPreview = registerDiscordOnboardingPreview(
      startDiscordOnboardingPreview,
    );
    const unregisterPlaylistsPreview = registerPlaylistsOnboardingPreview(() => openFeaturePreview("playlists"));
    const reopenRestoredTips = () => {
      if (resolveActiveOnboardingSteps().length === 0) return;
      setOnboardingNonce((n) => n + 1);
      setOnboardingOpen(true);
    };
    window.addEventListener(TIPS_RESTORED_EVENT, reopenRestoredTips);

    const unlistenDebugBootSplash = listen("debug-preview-boot-splash", () => {
      if (useRuforgeStore.getState().settings.showDebuggingSettings !== true) return;
      showBootSplashPreview();
    });

    const unlistenDebugCrashUi = listen("debug-preview-crash-ui", () => {
      if (useRuforgeStore.getState().settings.showDebuggingSettings !== true) return;
      setCrashRecoveryPreview("ui");
    });

    const unlistenDebugCrashFatal = listen("debug-preview-crash-fatal", () => {
      if (useRuforgeStore.getState().settings.showDebuggingSettings !== true) return;
      setCrashRecoveryPreview("fatal");
    });

    const unlistenDebugReplayDownloadBatch = listen("debug-replay-download-batch", () => {
      if (!import.meta.env.DEV) return;
      if (useRuforgeStore.getState().settings.showDebuggingSettings !== true) return;
      void import("@/lib/replayLastDownloadBatch").then(({ replayLastDownloadBatch }) => {
        void replayLastDownloadBatch();
      });
    });

    const unlistenOpenWhatsNew = listen("ruforge-open-whats-new", () => {
      const notes = whatsNewToShow();
      if (notes) setPostInstall(notes);
    });

    return () => {
      void unlistenStop.then((f) => f());
      void unlistenMiniTeardown.then((f) => f());
      void unlistenHandoffSync.then((f) => f());
      void unlistenManualUpdaterCheck.then((f) => f());
      void unlistenDebugOnboarding.then((f) => f());
      void unlistenDebugDiscordOnboarding.then((f) => f());
      unregisterReplayPreview();
      unregisterDiscordPreview();
      unregisterPlaylistsPreview();
      window.removeEventListener(TIPS_RESTORED_EVENT, reopenRestoredTips);
      void unlistenDebugBootSplash.then((f) => f());
      void unlistenDebugCrashUi.then((f) => f());
      void unlistenDebugCrashFatal.then((f) => f());
      void unlistenDebugReplayDownloadBatch.then((f) => f());
      void unlistenOpenWhatsNew.then((f) => f());
    };
  }, [performUpdateCheckRef, setPostInstall]);

  useEffect(() => {
    if (!crashRecoveryPreview) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setCrashRecoveryPreview(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [crashRecoveryPreview]);

  return {
    onboardingOpen,
    setOnboardingOpen,
    onboardingNonce,
    crashRecoveryPreview,
    setCrashRecoveryPreview,
  };
}
