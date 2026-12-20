import { useEffect, useState } from "react";
import { emit } from "@tauri-apps/api/event";
import { useRuforgeStore } from "../../../store/ruforgeStore";
import {
  clearLastDownloadBatchRecord,
  formatLastBatchSummary,
  getDevReplayMode,
  readLastDownloadBatchRecord,
  setDevReplayMode,
  type DevReplayMode,
} from "../../../lib/devLastDownloadBatch";
import { SettingItem, SettingsSection } from "../settingsChrome";
import { SettingsButton } from "../SettingsButton";
import { SettingsSegmented, type SegmentedOption } from "../SettingsSegmented";

const MODES: SegmentedOption<DevReplayMode>[] = [
  { value: "real", label: "For real" },
  { value: "simulate", label: "Fake" },
];

/** Dev builds only. */
export function DownloadReplaySection({ active }: { active: boolean }) {
  const notify = useRuforgeStore((s) => s.notify);
  const downloadJobs = useRuforgeStore((s) => s.downloadJobs);
  const [mode, setModeState] = useState<DevReplayMode>(() => getDevReplayMode());
  const [summary, setSummary] = useState(() => formatLastBatchSummary(readLastDownloadBatchRecord()));
  const queueBusy = downloadJobs.some(
    (j) => j.status === "queued" || j.status === "downloading" || j.status === "paused",
  );
  const hasLastBatch = (readLastDownloadBatchRecord()?.items.length ?? 0) > 0;

  useEffect(() => {
    if (!active) return;
    setSummary(formatLastBatchSummary(readLastDownloadBatchRecord()));
  }, [active, downloadJobs.length]);

  const changeMode = (next: DevReplayMode) => {
    setDevReplayMode(next);
    setModeState(next);
  };

  return (
    <SettingsSection title="Redo downloads" keywords="replay redownload batch simulate yt-dlp queue">
      <SettingItem
        title="How to redo"
        description="For real runs yt-dlp again, then deletes the files it made. Fake plays the queue and progress without touching the network."
        keywords="replay mode real simulate"
        control={<SettingsSegmented value={mode} options={MODES} onChange={changeMode} ariaLabel="How to redo downloads" />}
      />
      <SettingItem
        title="Redo the last batch"
        description={summary}
        keywords="replay batch redownload"
        control={
          <div className="flex flex-col items-end gap-2">
            <SettingsButton
              disabled={!hasLastBatch || queueBusy}
              onClick={() => void emit("debug-replay-download-batch")}
            >
              Redo
            </SettingsButton>
            <button
              type="button"
              disabled={!hasLastBatch}
              onClick={() => {
                clearLastDownloadBatchRecord();
                setSummary(formatLastBatchSummary(readLastDownloadBatchRecord()));
                notify("Forgot the last batch.", "info");
              }}
              className="text-[10px] font-bold tracking-wide text-stone-500 hover:text-stone-300 transition-colors disabled:opacity-40"
            >
              Forget it
            </button>
          </div>
        }
      />
    </SettingsSection>
  );
}
