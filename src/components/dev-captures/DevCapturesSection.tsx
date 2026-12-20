import { useDevCapturesList } from "../../hooks/useDevCapturesList";
import { SearchableBlock, SettingsSection } from "../settings/settingsChrome";
import { DevCapturesGrid } from "./DevCapturesGrid";

export function DevCapturesSettingsSection() {
  const { entries, folderPath, loading } = useDevCapturesList(true);

  return (
    <SettingsSection
      title="Bug screenshots"
      keywords="dev captures screenshot capture annotate diagnostics"
      intro={
        <p>
          Hover the RuForge icon in the top-left corner and click capture. Shots save to{" "}
          <span className="font-mono text-stone-400">{folderPath || "…"}</span>. Right-click the icon to edit the last
          one or open this list. Shots and clips from the agent app land here too, named agent_.
        </p>
      }
    >
      <SearchableBlock keywords="screenshot capture annotate">
        {loading && entries.length === 0 ? (
          <p className="py-6 text-center text-sm text-stone-500">loading…</p>
        ) : (
          <DevCapturesGrid entries={entries} />
        )}
      </SearchableBlock>
    </SettingsSection>
  );
}
