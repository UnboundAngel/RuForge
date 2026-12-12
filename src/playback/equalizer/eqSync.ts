import { useRuforgeStore } from "@/store/ruforgeStore";
import { SETTINGS_LS_KEY } from "@/store/settingsFileSync";
import { loadMergedSettings } from "@/store/types";
import { applyEqualizer } from "./eqChain";
import { followEqualizerDrafts } from "./eqDraftChannel";
import { normalizeEqualizer } from "./eqPresets";

let started = false;

/**
 * Feeds every live chain from the settings. The main window follows the store; pop-out windows
 * never see store changes from other windows, so they follow the shared localStorage copy
 * (the same route the mini player already uses for its other settings).
 */
export function startEqualizerSync(): void {
  if (started) return;
  started = true;
  let last = useRuforgeStore.getState().settings.equalizer;
  applyEqualizer(normalizeEqualizer(last));
  useRuforgeStore.subscribe((s) => {
    const next = s.settings.equalizer;
    if (next === last) return;
    last = next;
    applyEqualizer(normalizeEqualizer(next));
  });
  window.addEventListener("storage", (e) => {
    if (e.key === SETTINGS_LS_KEY) applyEqualizer(loadMergedSettings().equalizer);
  });
  followEqualizerDrafts();
}
