import { READY, setToolRows, useToolRowsStore, type HealthTool } from "./toolRowsStore";

const MB = 1024 * 1024;
/** A ~50 Mbit/s line. */
const BYTES_PER_MS = 6250;
const TICK_MS = 100;

type Stage = { tools: HealthTool[]; bytes: number; unpackMs: number };

// Sizes the real installers fetch: yt-dlp's estimate (tools/ytdlp.rs), the Windows ffmpeg zip from
// tools-v2.json, which carries FFprobe too, and Deno's Windows zip. Unpack times are a mid-range laptop's SSD.
const STAGES: Stage[] = [
  { tools: ["yt-dlp"], bytes: 18 * MB, unpackMs: 0 },
  { tools: ["FFmpeg", "FFprobe"], bytes: 170_544_161, unpackMs: 4500 },
  { tools: ["Deno"], bytes: 45 * MB, unpackMs: 2000 },
];

type Run = { stages: Stage[]; at: number; received: number; unpackLeft: number | null; speed: number; last: number };

let timer: number | undefined;

function stop(): void {
  window.clearInterval(timer);
  timer = undefined;
}

const ALL_MISSING: Record<HealthTool, boolean> = { "yt-dlp": true, FFmpeg: true, FFprobe: true, Deno: true };

/** Turning it on starts with every tool missing, so the full run is one click away. */
export function setPreviewOn(on: boolean): void {
  stop();
  useToolRowsStore.setState({ previewOn: on, previewMissing: on ? ALL_MISSING : {}, rows: {}, previewRunning: false });
}

/** Debugging switch per tool; any change resets the rows so the run can be played again. */
export function setPreviewMissing(tool: HealthTool, missing: boolean): void {
  stop();
  useToolRowsStore.setState((s) => ({
    previewMissing: { ...s.previewMissing, [tool]: missing },
    rows: {},
    previewRunning: false,
  }));
}

/** Moves the current stage on by one tick; false once every stage has landed. */
function advance(run: Run, dt: number): boolean {
  const st = run.stages[run.at];
  if (run.unpackLeft === null) {
    // Throughput wanders like a real line instead of filling at one rate.
    run.speed = run.speed * 0.7 + BYTES_PER_MS * (0.4 + Math.random() * 1.2) * 0.3;
    run.received = Math.min(st.bytes, run.received + run.speed * dt);
    if (run.received < st.bytes) {
      setToolRows(st.tools, { step: "downloading", fraction: run.received / st.bytes, bytes: st.bytes });
      return true;
    }
    run.unpackLeft = st.unpackMs;
  } else {
    run.unpackLeft -= dt;
  }
  if (run.unpackLeft > 0) {
    setToolRows(st.tools, { step: "unpacking", fraction: 1, bytes: st.bytes });
    return true;
  }
  setToolRows(st.tools, READY);
  run.at += 1;
  run.received = 0;
  run.unpackLeft = null;
  return run.at < run.stages.length;
}

/** Plays the picked tools' install on stub timings, one after another; nothing is downloaded or written. */
export function playInstallPreview(): void {
  const { previewMissing, previewRunning } = useToolRowsStore.getState();
  if (previewRunning) return;
  const stages = STAGES.map((st) => ({ ...st, tools: st.tools.filter((t) => previewMissing[t]) })).filter(
    (st) => st.tools.length > 0,
  );
  if (stages.length === 0) return;
  setToolRows(
    stages.flatMap((st) => st.tools),
    { step: "waiting", fraction: 0, bytes: 0 },
  );
  useToolRowsStore.setState({ previewRunning: true });
  const run: Run = { stages, at: 0, received: 0, unpackLeft: null, speed: BYTES_PER_MS, last: performance.now() };
  timer = window.setInterval(() => {
    const now = performance.now();
    const more = advance(run, now - run.last);
    run.last = now;
    if (more) return;
    stop();
    useToolRowsStore.setState({ previewRunning: false });
  }, TICK_MS);
}
