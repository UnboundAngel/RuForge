import { useRuforgeStore } from "@/store/ruforgeStore";
import { CompanionSettingsSection } from "../CompanionSettingsSection";
import { SettingsTabGroup, useSettingsTabShown } from "../tabs/SettingsTabGroup";
import { DownloadReplaySection } from "./DownloadReplaySection";
import { ExperimentalSection } from "./ExperimentalSection";
import { LibraryToolsSection } from "./LibraryToolsSection";
import { LogsDiagnosticsSection } from "./LogsDiagnosticsSection";
import { RecordingModeSection } from "./RecordingModeSection";
import { ScreenPreviewsSection } from "./ScreenPreviewsSection";
import { UpdatesPreviewSection } from "./UpdatesPreviewSection";

/** Release work comes first, then previews, companion, library tools and toggles. The tall log tree and capture gallery go last. */
export function DebuggingTab() {
  const devTools = useRuforgeStore((s) => s.settings.showDebuggingSettings);
  const active = useSettingsTabShown("debugging");
  return (
    <SettingsTabGroup tab="debugging">
      <UpdatesPreviewSection />
      <ScreenPreviewsSection />
      {devTools ? <CompanionSettingsSection active={active} /> : null}
      <LibraryToolsSection />
      <ExperimentalSection />
      <RecordingModeSection />
      {import.meta.env.DEV ? <DownloadReplaySection active={active} /> : null}
      <LogsDiagnosticsSection showDevTools={devTools} />
    </SettingsTabGroup>
  );
}
