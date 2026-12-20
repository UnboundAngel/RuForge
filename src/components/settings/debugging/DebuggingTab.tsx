import { useRuforgeStore } from "@/store/ruforgeStore";
import { CompanionSettingsSection } from "../CompanionSettingsSection";
import { SettingsTabGroup } from "../tabs/SettingsTabGroup";
import { useSettingsTabShown } from "../tabs/useSettingsTabShown";
import { isLinuxPlatform } from "../../../platformPaths";
import { AgentAppSection } from "./AgentAppSection";
import { DownloadReplaySection } from "./DownloadReplaySection";
import { DownloadToolsPreviewSection } from "./DownloadToolsPreviewSection";
import { ExperimentalSection } from "./ExperimentalSection";
import { LibraryToolsSection } from "./LibraryToolsSection";
import { LogsDiagnosticsSection } from "./LogsDiagnosticsSection";
import { RecordingModeSection } from "./RecordingModeSection";
import { ScreenPreviewsSection, TourPreviewsSection } from "./ScreenPreviewsSection";
import { UpdatesPreviewSection } from "./UpdatesPreviewSection";

/** Release work comes first, then previews, the mobile app, library tools and toggles. The tall log tree and screenshot gallery go last. */
export function DebuggingTab() {
  const devTools = useRuforgeStore((s) => s.settings.showDebuggingSettings);
  const active = useSettingsTabShown("debugging");
  return (
    <SettingsTabGroup tab="debugging">
      <UpdatesPreviewSection />
      <DownloadToolsPreviewSection />
      <TourPreviewsSection />
      <ScreenPreviewsSection />
      {devTools ? <CompanionSettingsSection active={active} /> : null}
      <LibraryToolsSection />
      {import.meta.env.DEV ? <ExperimentalSection /> : null}
      <RecordingModeSection />
      {import.meta.env.DEV ? <DownloadReplaySection active={active} /> : null}
      {import.meta.env.DEV && !isLinuxPlatform() ? <AgentAppSection active={active} /> : null}
      <LogsDiagnosticsSection showDevTools={devTools} />
    </SettingsTabGroup>
  );
}
