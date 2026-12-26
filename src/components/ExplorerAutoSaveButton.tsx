import { useRuforgeStore } from "../store/ruforgeStore";
import { TitlebarHoverButton } from "./TitlebarHoverButton";
import { AutoSaveCloud } from "@/components/icons/AutoSaveCloud";

/** Explorer title bar toggle for Settings > Downloads > Auto-save Watched Videos. */
export function ExplorerAutoSaveButton() {
  const on = useRuforgeStore((s) => s.settings.autoDownloadWatchedVideos);
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  const label = on ? "Auto-save on: watched videos download" : "Auto-save watched videos";
  return (
    <TitlebarHoverButton
      tooltip={label}
      aria-label={label}
      aria-pressed={on}
      onClick={() => void updateSetting("autoDownloadWatchedVideos", !on)}
      className={on ? "text-[color:var(--accent)]" : ""}
    >
      <AutoSaveCloud on={on} size={18} />
    </TitlebarHoverButton>
  );
}
