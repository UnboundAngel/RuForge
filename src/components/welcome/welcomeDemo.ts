import { useCallback, useEffect, useRef, useState } from "react";
import type { ToolsInstallStep, ToolsStatus } from "@/store/toolsInstallStore";
import type { DemoToolsScenario } from "./welcomeStore";
import type { RunState } from "./welcomeSetupState";

type Leg = { tool: "ffmpeg" | "yt-dlp" | null; step: ToolsInstallStep; ms: number; to: number };

const MB = 1024 * 1024;
const FFMPEG_BYTES = 54 * MB;
const YTDLP_BYTES = 40 * MB;
const SPLIT = FFMPEG_BYTES / (FFMPEG_BYTES + YTDLP_BYTES);

/**
 * A real first install on linux at about 12 MB/s, timed from the files it wrote: checking the manifest,
 * the ffmpeg archive, its hash check, unpacking ffmpeg and ffprobe (no progress while it runs), then yt-dlp.
 */
const LEGS: Leg[] = [
  { tool: null, step: "downloading", ms: 600, to: 0 },
  { tool: "ffmpeg", step: "downloading", ms: 4500, to: SPLIT },
  { tool: "ffmpeg", step: "verifying", ms: 400, to: SPLIT },
  { tool: "ffmpeg", step: "extracting", ms: 3800, to: SPLIT },
  { tool: "yt-dlp", step: "downloading", ms: 3400, to: 1 },
  { tool: "yt-dlp", step: "verifying", ms: 300, to: 1 },
];
const DONE_MS = 500;
const TICK_MS = 100;

/** A faked failure strikes this far into the download; a faked stall freezes it past the 20s slow notice. */
const FAIL_AT_MS = 2800;
const STALL_AT_MS = 2200;
const STALL_FOR_MS = 22_000;

export type DemoRunOptions = { failAtMs?: number; stall?: { atMs: number; forMs: number } };

export function demoStatus(real: ToolsStatus | null): ToolsStatus {
  return {
    ytdlp: false,
    ffmpeg: false,
    ffprobe: false,
    installing: false,
    downloadBytes: FFMPEG_BYTES + YTDLP_BYTES,
    // Linux shows the side quest; a demo never runs the real codec install.
    codecPack: real?.codecPack ? { ...real.codecPack, installed: false, installing: false } : null,
  };
}

/** Wall time minus the frozen stretch, so a stall holds the bar still and then carries on. */
function playbackTime(elapsed: number, stall: DemoRunOptions["stall"]): number {
  if (!stall || elapsed < stall.atMs) return elapsed;
  return elapsed < stall.atMs + stall.forMs ? stall.atMs : elapsed - stall.forMs;
}

export function demoRunAt(elapsed: number, status: ToolsStatus, opts: DemoRunOptions = {}): RunState {
  const shown = playbackTime(elapsed, opts.stall);
  let from = 0;
  let offset = 0;
  let fraction = 0;
  for (const leg of LEGS) {
    if (shown < offset + leg.ms) {
      fraction = from + ((shown - offset) / leg.ms) * (leg.to - from);
      if (opts.failAtMs !== undefined && elapsed >= opts.failAtMs) {
        return { status, phase: "error", installKind: "download", tool: leg.tool, step: leg.step, fraction, error: "Connection reset by peer (demo)" };
      }
      return { status, phase: "installing", installKind: "download", tool: leg.tool, step: leg.step, fraction, error: null };
    }
    from = leg.to;
    offset += leg.ms;
  }
  const done = shown >= offset + DONE_MS;
  return {
    status: done ? { ...status, ytdlp: true, ffmpeg: true, ffprobe: true } : status,
    phase: done ? "idle" : "done",
    installKind: "download",
    tool: null,
    step: "downloading",
    fraction: 1,
    error: null,
  };
}

function optionsFor(scenario: DemoToolsScenario, attempt: number): DemoRunOptions {
  const failing =
    (scenario === "fails-once" && attempt <= 1) ||
    (scenario === "fails-twice" && attempt <= 2) ||
    (scenario === "offline" && attempt <= 1);
  if (failing) return { failAtMs: FAIL_AT_MS };
  if (scenario === "slow" && attempt === 1) return { stall: { atMs: STALL_AT_MS, forMs: STALL_FOR_MS } };
  return {};
}

/** Debugging replay: the tools quest as on a fresh install, its download faked on a real run's timings. */
export function useToolsDemo(active: boolean, real: ToolsStatus | null, scenario: DemoToolsScenario) {
  const [run, setRun] = useState<RunState | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const status = useRef(demoStatus(real));
  const started = useRef(false);
  const attempts = useRef(0);

  // Until the replay starts, follow the real status as it lands, so linux gets its side quest.
  useEffect(() => {
    status.current = demoStatus(real);
    if (active && !started.current) setRun(idleRun(status.current));
  }, [active, real]);

  useEffect(() => () => window.clearInterval(timer.current), []);

  const start = useCallback(() => {
    window.clearInterval(timer.current);
    started.current = true;
    attempts.current += 1;
    const opts = optionsFor(scenario, attempts.current);
    const startedAt = performance.now();
    timer.current = window.setInterval(() => {
      const next = demoRunAt(performance.now() - startedAt, status.current, opts);
      setRun(next);
      if (next.phase === "idle" || next.phase === "error") window.clearInterval(timer.current);
    }, TICK_MS);
  }, [scenario]);

  return { run: active ? run : null, start };
}

function idleRun(status: ToolsStatus): RunState {
  return { status, phase: "idle", installKind: "download", tool: null, step: "downloading", fraction: 0, error: null };
}
