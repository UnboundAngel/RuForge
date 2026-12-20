import { useRuforgeStore } from "@/store/ruforgeStore";
import { revealAnchor } from "@/components/whats-new/revealAnchor";

export function openEqualizerSettings(): void {
  const s = useRuforgeStore.getState();
  s.setSettingsTab("playback");
  s.openSettings();
  revealAnchor("equalizer");
}
