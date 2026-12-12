import { open as openDirectoryDialog } from "@tauri-apps/plugin-dialog";
import { normalizeScanDirKey } from "@/lib/libraryConfig";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { SettingItem, SettingsSection } from "../settingsChrome";
import { SettingsActionRow } from "../SettingsButton";
import { SettingsSegmented, type SegmentedOption } from "../SettingsSegmented";

const STORAGE_TARGET_OPTIONS: readonly SegmentedOption<boolean>[] = [
  { value: true, label: "Internal" },
  { value: false, label: "Custom" },
];

async function pickFolder(): Promise<string | null> {
  const selected = await openDirectoryDialog({ directory: true, multiple: false });
  return typeof selected === "string" ? selected : null;
}

export function DownloadLocationSection() {
  const outputDir = useRuforgeStore((s) => s.outputDir);
  const saveToInternal = useRuforgeStore((s) => s.saveToInternal);
  const internalVault = useRuforgeStore((s) => s.internalVault);
  const libraryScanDirs = useRuforgeStore((s) => s.libraryScanDirs);
  const addLibraryScanDir = useRuforgeStore((s) => s.addLibraryScanDir);
  const removeLibraryScanDir = useRuforgeStore((s) => s.removeLibraryScanDir);
  const handleSetSaveToInternal = useRuforgeStore((s) => s.handleSetSaveToInternal);
  const setOutputDir = useRuforgeStore((s) => s.setOutputDir);
  const notify = useRuforgeStore((s) => s.notify);

  const changeOutputDir = async () => {
    const dir = await pickFolder();
    if (dir) setOutputDir(dir);
  };

  const addScanFolder = async () => {
    const dir = await pickFolder();
    if (!dir) return;
    const key = normalizeScanDirKey(dir);
    if (key === normalizeScanDirKey(internalVault)) {
      notify("Internal vault is always scanned.", "info");
    } else if (libraryScanDirs.some((d) => normalizeScanDirKey(d) === key)) {
      notify("That folder is already in the library scan list.", "info");
    } else {
      addLibraryScanDir(dir);
      notify("Folder added to library scan.");
    }
  };

  return (
    <SettingsSection title="Location">
      <SettingItem
        title="Storage Target"
        description={saveToInternal ? "Saving to RuForge Internal Vault." : "Saving to Custom Download Path."}
        control={
          <SettingsSegmented
            value={saveToInternal}
            options={STORAGE_TARGET_OPTIONS}
            ariaLabel="Storage target"
            onChange={handleSetSaveToInternal}
          />
        }
      />
      <SettingsActionRow
        title="Download Path"
        description={
          saveToInternal
            ? `Used when Storage Target is CUSTOM (not used while INTERNAL is on). Current: ${outputDir}`
            : `New downloads save here. Current: ${outputDir}`
        }
        action="Change directory"
        onAction={() => void changeOutputDir()}
      />
      <SettingItem
        title="Library scan locations"
        description="Folders that show up in your library. Downloads still save where they did."
      />
      <SettingItem
        title="Internal vault"
        description={internalVault || "Internal media folder"}
        control={
          <span className="text-[9px] font-black uppercase tracking-widest text-stone-600">Always on</span>
        }
      />
      {libraryScanDirs.map((dir) => (
        <SettingsActionRow
          key={dir}
          title="Scan folder"
          description={dir}
          danger
          action="Remove"
          onAction={() => removeLibraryScanDir(dir)}
        />
      ))}
      <SettingsActionRow
        title="Add library scan folder"
        description="Shows files from another folder or drive without downloading there."
        action="Add folder"
        onAction={() => void addScanFolder()}
      />
    </SettingsSection>
  );
}
