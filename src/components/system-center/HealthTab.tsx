import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Download, Loader2 } from "@/components/icons/blade/icons";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { exitTransition, motionDuration, overlayFadeTransition } from "@/lib/overlayMotion";
import { installTools, refreshToolsStatus } from "@/lib/toolsInstallFlow";
import { useToolsInstallStore } from "@/store/toolsInstallStore";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { DiskSpaceProbe } from "@/storageFit";
import { useDenoStatus } from "@/hooks/useDenoStatus";
import { PillButton } from "./SystemCenterParts";
import { WARN_TEXT } from "./warnText";
import { CheckRow, type CheckState } from "./HealthCheckRow";
import { isInFlight, setToolRows, useToolRowsStore, type HealthTool, type RowProgress } from "./toolRowsStore";
import { playInstallPreview } from "./toolInstallPreview";
import { formatBytes, useInvoked, type SystemCenterInfo } from "./systemCenterData";

const LOW_DISK_BYTES = 5 * 1024 ** 3;

type Check = { label: string; job?: string; state: CheckState; detail: string; progress?: RowProgress };

function toolCheck(label: string, job: string, present: boolean | undefined, progress?: RowProgress): Check {
  // An installed tool's own updates also report progress; only a missing tool's row shows it.
  if (progress && present !== true) {
    return progress.step === "ready"
      ? { label, job, state: "ok", detail: "Ready", progress }
      : { label, job, state: "warn", detail: "Missing", progress };
  }
  if (present === undefined) return { label, job, state: "pending", detail: "Checking" };
  return present ? { label, job, state: "ok", detail: "Ready" } : { label, job, state: "warn", detail: "Missing" };
}

function boolCheck(label: string, value: boolean | null | undefined, ok: string, bad: string, none = ok): Check {
  if (value === undefined) return { label, state: "pending", detail: "Checking" };
  if (value === null) return { label, state: "ok", detail: none };
  return value ? { label, state: "ok", detail: ok } : { label, state: "warn", detail: bad };
}

function diskCheck(probe: DiskSpaceProbe | null | undefined): Check {
  const label = "Downloads drive";
  if (probe === undefined) return { label, state: "pending", detail: "Checking" };
  if (probe?.freeBytes == null) return { label, state: "warn", detail: "Couldn't read" };
  const free = formatBytes(probe.freeBytes);
  return probe.freeBytes < LOW_DISK_BYTES
    ? { label, state: "warn", detail: `Only ${free} left` }
    : { label, state: "ok", detail: `${free} free` };
}

function useDownloadsDiskProbe(): DiskSpaceProbe | null | undefined {
  const outputDir = useRuforgeStore((s) => s.outputDir);
  const [probe, setProbe] = useState<DiskSpaceProbe | null | undefined>(undefined);
  useEffect(() => {
    if (!outputDir) {
      setProbe(null);
      return;
    }
    let live = true;
    invoke<DiskSpaceProbe[]>("get_disk_space", { dirs: [outputDir] })
      .then((probes) => live && setProbe(probes[0] ?? null))
      .catch(() => live && setProbe(null));
    return () => {
      live = false;
    };
  }, [outputDir]);
  return probe;
}

const overall = (checks: Check[]): CheckState =>
  checks.some((c) => c.state === "pending") ? "pending" : checks.some((c) => c.state === "warn") ? "warn" : "ok";

function verdictTitle(state: CheckState, warnings: number, installing: number): string {
  if (installing > 0) return `Installing ${installing} ${installing === 1 ? "tool" : "tools"}`;
  if (state === "pending") return "Checking";
  if (state === "ok") return "Everything checks out";
  return `${warnings} ${warnings === 1 ? "thing needs" : "things need"} a look`;
}

const TOOLS: { label: HealthTool; job: string }[] = [
  { label: "yt-dlp", job: "fetches videos" },
  { label: "FFmpeg", job: "joins audio and video" },
  { label: "FFprobe", job: "reads file details" },
  { label: "Deno", job: "helps with YouTube" },
];

function useToolChecks() {
  const tools = useToolsInstallStore((s) => s.status);
  const toolsInstalling = useToolsInstallStore((s) => s.phase === "installing");
  const rows = useToolRowsStore((s) => s.rows);
  const preview = useToolRowsStore((s) => s.previewOn);
  const previewMissing = useToolRowsStore((s) => s.previewMissing);
  const deno = useDenoStatus();
  const notify = useRuforgeStore((s) => s.notify);

  useEffect(() => {
    const { previewRunning } = useToolRowsStore.getState();
    // Rows left from an earlier run would hide a tool that has gone missing since.
    if (!previewRunning && useToolsInstallStore.getState().phase !== "installing") setToolRows(TOOLS.map((t) => t.label), null);
  }, []);

  const real = [tools?.ytdlp, tools?.ffmpeg, tools?.ffprobe, deno.status?.present];
  const present = preview ? TOOLS.map((t) => !previewMissing[t.label]) : real;
  const checks = TOOLS.map((t, i) => toolCheck(t.label, t.job, present[i], rows[t.label]));
  const install = async () => {
    if (preview) return playInstallPreview();
    if (tools != null && !(tools.ytdlp && tools.ffmpeg && tools.ffprobe)) await installTools();
    if (deno.status?.present !== false) return;
    const result = await deno.install();
    if (result.ok) return;
    setToolRows(["Deno"], null);
    notify(result.error ?? "Couldn't install Deno", "error");
  };
  const inFlight = checks.filter((c) => isInFlight(c.progress)).length;
  return {
    checks,
    inFlight,
    missing: checks.some((c) => c.state === "warn"),
    installing: inFlight > 0 || (!preview && (toolsInstalling || deno.installing)),
    install,
  };
}

function CheckGroup({ title, checks }: { title: string; checks: Check[] }) {
  return (
    <div>
      <p className="pt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-500">{title}</p>
      {checks.map((c) => (
        <CheckRow key={c.label} {...c} />
      ))}
    </div>
  );
}

export function HealthTab() {
  const info = useInvoked<SystemCenterInfo>("system_center_info");
  const disk = useDownloadsDiskProbe();
  const tools = useToolChecks();
  const reduce = useReducedMotion();

  useEffect(() => {
    void refreshToolsStatus();
  }, []);

  const fileChecks = [
    diskCheck(disk),
    boolCheck("App data folder", info?.appDataWritable, "Writable", "Read-only"),
    boolCheck("Settings file", info?.settingsFileOk, "Readable", "Damaged, restore a backup in Recovery", "Not created yet"),
  ];
  const all = [...tools.checks, ...fileChecks];
  const state = overall(all);
  const warnings = all.filter((c) => c.state === "warn" && !isInFlight(c.progress)).length;

  return (
    <div className="space-y-6">
      <header className="flex min-h-10 items-center justify-between gap-4 px-1">
        <p
          className={cn(
            "min-w-0 font-display text-[30px] font-bold leading-tight tracking-tight",
            state === "warn" && tools.inFlight === 0 ? WARN_TEXT : "text-stone-50",
          )}
        >
          {verdictTitle(state, warnings, tools.inFlight)}
        </p>
        <AnimatePresence initial={false}>
          {tools.missing && (
            <motion.div
              key="install"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96, transition: exitTransition(reduce, overlayFadeTransition) }}
              transition={motionDuration(reduce, overlayFadeTransition)}
            >
              <PillButton onClick={() => void tools.install()} disabled={tools.installing}>
                {tools.installing ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <Download size={13} aria-hidden />}
                {tools.installing ? "Installing" : "Install missing tools"}
              </PillButton>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <section className="rounded-[22px] bg-[color:var(--rf-field)] px-5 pb-2 pt-1">
        <CheckGroup title="Download tools" checks={tools.checks} />
        <div aria-hidden className="my-1 h-px bg-stone-500/20" />
        <CheckGroup title="Your drive and files" checks={fileChecks} />
      </section>
    </div>
  );
}
