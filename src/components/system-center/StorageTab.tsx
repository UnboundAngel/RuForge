import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { FolderOpen, RotateCw, Trash2 } from "@/components/icons/blade/icons";
import { askConfirm } from "@/components/confirmApi";
import { useIntervalTick } from "@/hooks/useIntervalTick";
import { formatRelativePlayed } from "@/lib/musicRelativeTime";
import { cn } from "@/lib/utils";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { DrivesOverview } from "./DrivesOverview";
import { PillButton, SectionLabel } from "./SystemCenterParts";
import { useStorageScan } from "./storageScan";
import { appStorageBytes, formatBytes, openAppFolder, type AppStorage } from "./systemCenterData";

type Slice = { label: string; hint: string; bytes: number };

function slices(s: AppStorage): Slice[] {
  return [
    { label: "Your data", hint: "Library, playlists, history and settings", bytes: s.yourData },
    { label: "Download tools", hint: "yt-dlp, FFmpeg and Deno", bytes: s.tools },
    { label: "Thumbnails and cache", hint: "Rebuilt on their own when needed", bytes: s.cache },
    { label: "Media probe cache", hint: "Speeds up reading your local files", bytes: s.probeCache },
    { label: "Web data", hint: "The app's own browser storage", bytes: s.webData },
    { label: "Logs", hint: "Kept for bug reports", bytes: s.logs },
  ];
}

/** Bars scale from the left so the fill animates on transform alone. */
function UsageRow({ label, hint, bytes, max }: Slice & { max: number }) {
  const share = max > 0 ? bytes / max : 0;
  return (
    <div className="py-2">
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-[13px] text-stone-200">{label}</span>
        <span className="text-[12.5px] tabular-nums text-stone-300">{formatBytes(bytes)}</span>
      </div>
      <p className="text-[11.5px] text-stone-500">{hint}</p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[color:var(--rf-field-raised)]">
        <div
          className="h-full origin-left rounded-full bg-[color:var(--accent)] transition-transform duration-500 ease-out"
          style={{ transform: `scaleX(${Math.max(share, bytes > 0 ? 0.01 : 0)})` }}
        />
      </div>
    </div>
  );
}

function ScanStatus({ scannedAt, scanning, onRescan }: { scannedAt: number | null; scanning: boolean; onRescan: () => void }) {
  // Re-renders each minute so "Scanned 2 mins ago" does not freeze while the tab sits open.
  useIntervalTick(60_000);
  return (
    <div className="flex items-center gap-2">
      <span className="mr-1 text-[11.5px] text-stone-500">
        {scanning ? "Checking for changes" : scannedAt ? `Scanned ${formatRelativePlayed(scannedAt)}` : null}
      </span>
      <PillButton onClick={onRescan} disabled={scanning}>
        <RotateCw size={13} aria-hidden className={cn(scanning && "animate-spin")} />
        Refresh
      </PillButton>
    </div>
  );
}

export function StorageTab() {
  const { scan, scanning, rescan } = useStorageScan();
  const storage = scan?.storage ?? null;
  const stats = useRuforgeStore((s) => s.storageStats);
  const refreshStats = useRuforgeStore((s) => s.refreshStorageStats);
  const notify = useRuforgeStore((s) => s.notify);
  const downloadDir = useRuforgeStore((s) => (s.saveToInternal ? s.internalVault : s.outputDir));

  useEffect(() => {
    void refreshStats();
  }, [refreshStats]);

  const rows = storage ? slices(storage) : [];
  const appTotal = storage ? appStorageBytes(storage) : 0;

  const clearProbeCache = async () => {
    const ok = await askConfirm({
      title: "Clear the media probe cache?",
      message: "RuForge forgets what it learned about your local files and reads them again the next time they show up. Nothing in your library is removed.",
      confirmLabel: "Clear cache",
      tone: "accent",
    });
    if (!ok) return;
    try {
      const n = await invoke<number>("clear_ruforge_cache");
      notify(`Cleared ${n} cached ${n === 1 ? "file" : "files"}`, "info");
      rescan();
    } catch (e) {
      console.warn("[RuForge] clear_ruforge_cache failed", e);
      notify("Couldn't clear the cache", "error");
    }
  };

  const downloads = stats?.total_bytes ?? 0;
  const listed: Slice[] = [
    {
      label: "Downloads",
      hint: stats ? `${stats.file_count.toLocaleString()} ${stats.file_count === 1 ? "file" : "files"} in your downloads folder` : "Counting your downloads",
      bytes: downloads,
    },
    ...rows,
  ];
  const max = Math.max(...listed.map((r) => r.bytes), 0);

  return (
    <div className="space-y-7">
      <DrivesOverview downloadDir={downloadDir} share={{ downloadsBytes: downloads, appBytes: appTotal }} />

      <section>
        <SectionLabel
          action={
            <div className="flex items-center gap-2">
              <ScanStatus scannedAt={scan?.scannedAt ?? null} scanning={scanning} onRescan={rescan} />
              <PillButton onClick={() => void openAppFolder("data")}>
                <FolderOpen size={13} aria-hidden />
                Open folder
              </PillButton>
              <PillButton onClick={() => void clearProbeCache()} disabled={!storage || storage.probeCache === 0}>
                <Trash2 size={13} aria-hidden />
                Clear cache
              </PillButton>
            </div>
          }
        >
          What RuForge keeps
        </SectionLabel>
        <div className="grid grid-cols-2 gap-x-8 px-1">
          {listed.map((r) => (
            <UsageRow key={r.label} {...r} max={max} />
          ))}
        </div>
      </section>
    </div>
  );
}
