import { Terminal } from "@/components/icons/blade/icons";
import { closeCodecSheet, useCodecSheetStore } from "@/lib/codecPackFlow";
import { copyPlainText } from "@/lib/copyPlainText";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useToolsInstallStore } from "@/store/toolsInstallStore";
import { SettingsModalBtnPrimary, SettingsModalBtnSecondary, SettingsModalShell } from "./SettingsModalShell";

const FALLBACK_COMMAND = "sudo apt-get install -y gstreamer1.0-libav";

/** Manual route for machines with no polkit agent and no terminal emulator RuForge can open. */
export function CodecPackSheet() {
  const open = useCodecSheetStore((s) => s.open);
  const command = useToolsInstallStore((s) => s.status?.codecPack?.instructions) ?? FALLBACK_COMMAND;

  const copy = async () => {
    const ok = await copyPlainText(command);
    useRuforgeStore.getState().notify(ok ? "Command copied." : "Could not copy the command.", ok ? undefined : "error");
  };

  return (
    <SettingsModalShell
      open={open}
      onClose={closeCodecSheet}
      titleId="codec-pack-sheet-title"
      title="Install the codec pack"
      eyebrow="Linux"
      icon={Terminal}
      description="RuForge could not open a terminal for you. Do it by hand, this window finishes on its own."
      maxWidthClass="max-w-md"
      footer={
        <>
          <SettingsModalBtnSecondary onClick={closeCodecSheet}>Close</SettingsModalBtnSecondary>
          <SettingsModalBtnPrimary onClick={() => void copy()}>Copy command</SettingsModalBtnPrimary>
        </>
      }
    >
      <ol className="flex flex-col gap-3 text-sm text-[color:var(--text-default,inherit)]">
        <li>1. Open a terminal.</li>
        <li className="flex flex-col gap-2">
          2. Paste this command.
          <code className="select-all break-all rounded-[var(--radius-input)] bg-black/25 px-3 py-2 font-mono text-xs">{command}</code>
        </li>
        <li>3. Enter your password when it asks.</li>
      </ol>
    </SettingsModalShell>
  );
}
