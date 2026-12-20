import { useToolsInstallStore } from "@/store/toolsInstallStore";
import { CodecPackRow } from "./CodecPackRow";
import { SettingsSection } from "./settingsChrome";

/** Linux-only tools group under Settings > Downloads; the backend reports no codec pack elsewhere. */
export function LinuxToolsSection() {
  const present = useToolsInstallStore((s) => s.status?.codecPack != null);
  if (!present) return null;
  return (
    <SettingsSection title="Linux">
      <CodecPackRow />
    </SettingsSection>
  );
}
