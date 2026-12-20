// Frame-time measurement for one animation in the real app: rAF deltas from the page, CPU time the
// app's processes spent (the UI process composites and presents, web processes style, lay out and
// paint) and how many style, layout and paint passes WebKit's Timeline saw. The remote Timeline
// reports zeroed timestamps on WebKitGTK, so passes are counted, not timed.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FRAME_MS = 1000 / 60;
const TICK_MS = 10; // USER_HZ 100
const COUNTED = ['RecalculateStyles', 'Layout', 'Paint', 'Composite'];

const START_RAF = `(() => {
  const ts = [];
  window.__rfFrames = { ts, on: true };
  // The rAF timestamp argument reads 0 on WebKitGTK's DMA-BUF path, so take the clock directly.
  const tick = () => { if (!window.__rfFrames.on) return; ts.push(performance.now()); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
})()`;
const STOP_RAF = `(() => { window.__rfFrames.on = false; return window.__rfFrames.ts; })()`;

function descendants(pid) {
  const out = [pid];
  try {
    const kids = execFileSync('ps', ['-o', 'pid=', '--ppid', String(pid)], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).map(Number);
    for (const k of kids) out.push(...descendants(k));
  } catch {
    // no children
  }
  return out;
}

/** utime+stime ticks per process name (comm), whole tree under the app pid. */
function cpuTicks(pids) {
  const by = {};
  for (const pid of pids) {
    try {
      const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
      let comm = stat.slice(stat.indexOf('(') + 1, stat.lastIndexOf(')'));
      // One web process per webview; keep them apart so main's cost is not hidden by the others.
      if (comm.startsWith('WebKitWebProc')) comm = `web:${pid}`;
      const f = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
      by[comm] = (by[comm] ?? 0) + Number(f[11]) + Number(f[12]);
    } catch {
      // exited
    }
  }
  return by;
}

function countRecord(rec, counts) {
  if (COUNTED.includes(rec.type)) counts[rec.type] = (counts[rec.type] ?? 0) + 1;
  for (const k of rec.children ?? []) countRecord(k, counts);
}

function stats(ts) {
  const d = ts.slice(1).map((t, i) => t - ts[i]);
  const s = [...d].sort((a, b) => a - b);
  const q = (x) => s[Math.min(s.length - 1, Math.floor(s.length * x))] ?? 0;
  const dropped = d.reduce((n, x) => n + Math.max(0, Math.round(x / FRAME_MS) - 1), 0);
  return { frames: d.length, p50: q(0.5), p95: q(0.95), max: s.at(-1) ?? 0, dropped, deltas: d.map(Math.round) };
}

/** Runs `trigger` (page JS) and records for `ms`. `appPid` adds CPU ms per process. */
export async function measureAnim(page, trigger, { ms = 700, appPid = null } = {}) {
  const passes = {};
  const off = page.on((m) => {
    if (m.method === 'Timeline.eventRecorded') countRecord(m.params.record, passes);
  });
  await page.send('Timeline.start', { maxCallStackDepth: 0 });
  await page.evaluate(START_RAF);
  await sleep(50);
  const pids = appPid ? descendants(appPid) : [];
  const before = cpuTicks(pids);
  await page.evaluate(trigger);
  await sleep(ms);
  const after = cpuTicks(pids);
  const ts = await page.evaluate(STOP_RAF);
  await page.send('Timeline.stop');
  await sleep(100);
  off();
  const cpu = Object.fromEntries(Object.keys(after).map((k) => [k, (after[k] - (before[k] ?? 0)) * TICK_MS]).filter(([, v]) => v > 0));
  return { ...stats(ts), passes, cpu };
}

function meanMap(runs, key) {
  const out = {};
  for (const r of runs) for (const [k, v] of Object.entries(r[key])) out[k] = (out[k] ?? 0) + v / runs.length;
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, Math.round(v)]).sort((a, b) => b[1] - a[1]));
}

/** Median frame stats over repeated runs; drops, passes and CPU are per-run means. */
export function summarize(runs) {
  const med = (k) => runs.map((r) => r[k]).sort((a, b) => a - b)[Math.floor(runs.length / 2)];
  return {
    runs: runs.length,
    p50: Number(med('p50').toFixed(1)),
    p95: Number(med('p95').toFixed(1)),
    max: Number(Math.max(...runs.map((r) => r.max)).toFixed(1)),
    droppedPerRun: Number((runs.reduce((n, r) => n + r.dropped, 0) / runs.length).toFixed(1)),
    passesPerRun: meanMap(runs, 'passes'),
    cpuMsPerRun: meanMap(runs, 'cpu'),
  };
}

const kv = (o) => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(', ') || 'none';
export const fmt = (s) => `p50 ${s.p50}ms p95 ${s.p95}ms max ${s.max}ms, ${s.droppedPerRun} dropped/run; passes/run ${kv(s.passesPerRun)}; cpu ms/run ${kv(s.cpuMsPerRun)}`;
