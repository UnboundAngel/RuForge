import { useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";

import { showTip } from "@/components/tips/tipStore";
import { useRuforgeStore } from "@/store/ruforgeStore";

type LibraryStatus = {
  total: number;
  measured: number;
  running: boolean;
  secPerFile: number | null;
};

// A handful of unmeasured files gets leveled by normal playback soon enough; a tip is noise.
const MIN_BACKLOG = 50;
const PAUSE_SEC = 0.15;

/** Opens the message, so the time is the first thing read. "1h 10m" stays one token; "1 h 10 min" reads as two numbers. */
function etaOpener(files: number, secPerFile: number | null): string {
  if (secPerFile == null) return "Hey!";
  const min = Math.round((files * (secPerFile + PAUSE_SEC)) / 60);
  if (min < 1) return "Got a minute?";
  if (min < 60) return `Got about ${min} min?`;
  return `Got about ${Math.floor(min / 60)}h ${min % 60}m?`;
}

function showLevelingTip(remaining: number, secPerFile: number | null, preview: boolean) {
  const count = remaining.toLocaleString();
  showTip({
    id: "leveling-backlog",
    message: `${etaOpener(remaining, secPerFile)} I can smooth out the volume on ${count} of your songs and videos in the background, so they stop jumping around.`,
    emphasis: count,
    dismissLabel: "Later",
    anchor: "volume",
    action: {
      label: "Go for it",
      run: () => {
        if (!preview) void invoke("loudness_measure_library").catch(() => {});
      },
    },
    onClose: () => {
      if (!preview) void useRuforgeStore.getState().updateSetting("volumeLevelingBacklogAsked", true);
    },
  });
}

/** Debugging preview: the real counts when there is a backlog, sample numbers otherwise. Saves and starts nothing. */
export async function previewLevelingBacklogPrompt() {
  const status = await invoke<LibraryStatus>("loudness_library_status").catch(() => null);
  const remaining = status ? status.total - status.measured : 0;
  if (status && remaining >= MIN_BACKLOG) showLevelingTip(remaining, status.secPerFile, true);
  else showLevelingTip(1240, 1.05, true);
}

/**
 * The first time something plays with a big unmeasured library, tips the user that RuForge can
 * level the rest in the background, until they answer it once.
 */
export function useLevelingBacklogPrompt() {
  const playingFile = useRuforgeStore((s) => s.playingFile);
  const shownRef = useRef(false);

  useEffect(() => {
    if (!playingFile || shownRef.current) return;
    const { settings } = useRuforgeStore.getState();
    if (settings.volumeLeveling === "off" || settings.volumeLevelingBacklogAsked) return;
    shownRef.current = true;
    void invoke<LibraryStatus>("loudness_library_status").then(
      (status) => {
        const remaining = status.total - status.measured;
        if (status.running || remaining < MIN_BACKLOG) return;
        showLevelingTip(remaining, status.secPerFile, false);
      },
      () => {
        shownRef.current = false;
      },
    );
  }, [playingFile]);
}
