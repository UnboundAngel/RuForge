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
  { value: "real", label: "Real" },
  { value: "simulate", label: "Simulate" },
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
    <SettingsSection title="Download replay" keywords="replay redownload batch simulate yt-dlp queue">
      <SettingItem
        title="Re-download replay mode"
        description="Real download runs yt-dlp then deletes resolved output paths. Simulate replays queue/UI paths without bandwidth."
        control={<SettingsSegmented value={mode} options={MODES} onChange={changeMode} ariaLabel="Re-download replay mode" />}
      />
      <SettingItem
        title="Re-download last batch"
        description={summary}
        keywords="replay batch"
        control={
          <div className="flex flex-col items-end gap-2">
            <SettingsButton
              disabled={!hasLastBatch || queueBusy}
              onClick={() => void emit("debug-replay-download-batch")}
            >
              Replay batch
            </SettingsButton>
            <button
              type="button"
              disabled={!hasLastBatch}
              onClick={() => {
                clearLastDownloadBatchRecord();
                setSummary(formatLastBatchSummary(readLastDownloadBatchRecord()));
                notify("Last batch record cleared.", "info");
              }}
              className="text-[10px] font-bold tracking-wide text-stone-500 hover:text-stone-300 transition-colors disabled:opacity-40"
            >
              Clear record
            </button>
          </div>
        }
      />
    </SettingsSection>
  );
}
