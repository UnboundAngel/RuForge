// Linux end-to-end smoke: launches the real debug app (isolated profile, own session bus, own Xvfb
// display), drives it over the WebKitGTK remote inspector plus real X11 input, and prints pass/fail per
// scenario. Run with --help. When to run it: AGENTS.md > Platforms and private data.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exitWith, failWith, printJson, setHint, useHints } from '../agent-hint.mjs';
import { launchApp } from './linux-smoke/app.mjs';
import { SCENARIOS, panicLines, settle } from './linux-smoke/scenarios.mjs';
import { hasTool } from './linux-smoke/x11.mjs';

useHints();
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CMD = 'node scripts/dev/linux-smoke.mjs';

const HELP = `Linux end-to-end smoke for the real running RuForge debug app.

usage: ${CMD} [options]

Launches src-tauri/target/debug/ruforge as a second, isolated app: a throwaway HOME, its own
D-Bus session (single-instance never hands off to a RuForge you already have open) and its own
Xvfb display (xdotool never moves your real mouse). The page code comes from the dev server on
the devUrl (Vite, port 1430), so start it first: npm run dev:app:linux, or node scripts/dev-vite.mjs.

Options:
  --only <id,id>     run only these scenarios (--list shows ids; startup always runs)
  --display <:n>     use this X display instead of a fresh Xvfb (e.g. :0, real window manager)
  --size <WxH>       Xvfb screen size (default 1600x1000)
  --bin <path>       debug binary (default: this checkout's, else the main checkout's)
  --build            cargo build the debug binary first, under flock, refusing if cargo already runs
  --origin <url>     dev server the binary loads (default: devUrl in tauri.conf.json); with --build it is
                     baked in, so a worktree can serve its own code: npx vite --port 1441 --strictPort
  --env <K=V>        extra app environment, repeatable (A/B a WebKit flag: WEBKIT_DISABLE_DMABUF_RENDERER=0)
  --keep             keep the throwaway profile and app.log
  --list             print the scenarios and exit
  --json             one JSON object on stdout
  --help`;

function parseArgs(argv) {
  const o = { only: null, display: null, size: '1600x1000', bin: null, origin: null, env: {}, build: false, keep: false, list: false, json: false, help: false };
  const flags = { '--build': 'build', '--keep': 'keep', '--list': 'list', '--json': 'json', '--help': 'help', '-h': 'help' };
  const values = { '--only': 'only', '--display': 'display', '--size': 'size', '--bin': 'bin', '--origin': 'origin' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (flags[a]) o[flags[a]] = true;
    else if (a === '--env' && /^\w+=/.test(argv[i + 1] ?? '')) {
      const [k, ...v] = argv[++i].split('=');
      o.env[k] = v.join('=');
    } else if (values[a] && argv[i + 1] !== undefined) o[values[a]] = argv[++i];
    else return { error: `unknown or incomplete argument ${a}` };
  }
  return o;
}

function mainCheckout() {
  try {
    const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: repoRoot, encoding: 'utf8' }).trim();
    return dirname(common);
  } catch {
    return repoRoot;
  }
}

function findBin(explicit) {
  if (explicit) return resolve(explicit);
  const rel = join('src-tauri', 'target', 'debug', 'ruforge');
  return [join(repoRoot, rel), join(mainCheckout(), rel)].find(existsSync) ?? join(repoRoot, rel);
}

function devOrigin() {
  const conf = JSON.parse(readFileSync(join(repoRoot, 'src-tauri', 'tauri.conf.json'), 'utf8'));
  return new URL(conf.build.devUrl).origin;
}

function missingTools(useXvfb) {
  const need = ['dbus-run-session', 'xdotool', 'xwininfo', 'python3', ...(useXvfb ? ['Xvfb'] : [])];
  const missing = need.filter((t) => !hasTool(t));
  const gi = spawnSync('python3', ['-c', "import gi; gi.require_version('Gtk', '3.0')"], { stdio: 'ignore' });
  if (gi.status !== 0) missing.push('python3-gi (GTK 3)');
  return missing;
}

/** One cargo at a time on this laptop: a second parallel build has frozen it before. */
function build(origin) {
  const busy = spawnSync('pgrep', ['-x', 'cargo'], { encoding: 'utf8' }).stdout.trim();
  if (busy) failWith(`cargo is already running (pid ${busy.split('\n').join(', ')})`, 'Nothing was built because another cargo is running; wait for it to finish (or reuse its binary without --build) and rerun.');
  const devConf = readFileSync(join(repoRoot, 'src-tauri', 'tauri.dev.conf.json'), 'utf8');
  console.log('building the debug binary (cargo build, flock /tmp/ruforge-cargo.lock)...');
  const r = spawnSync('flock', ['-n', '/tmp/ruforge-cargo.lock', 'cargo', 'build', '--bin', 'ruforge'], {
    cwd: join(repoRoot, 'src-tauri'),
    stdio: 'inherit',
    // What `tauri dev --config tauri.dev.conf.json` passes, so the binary keeps the dev identifier and data folder.
    env: { ...process.env, TAURI_CONFIG: JSON.stringify({ ...JSON.parse(devConf), build: { devUrl: origin } }) },
  });
  if (r.status !== 0) failWith(`cargo build failed (exit ${r.status})`, 'The debug build failed or the cargo lock was held; read the cargo output above, fix it and rerun with --build.');
}

function staleNote(bin) {
  try {
    const last = Number(execFileSync('git', ['log', '-1', '--format=%ct', '--', 'src-tauri'], { cwd: repoRoot, encoding: 'utf8' }).trim()) * 1000;
    return statSync(bin).mtimeMs < last ? `note: ${bin} is older than the last src-tauri commit here; rebuild with --build if Rust changed` : null;
  } catch {
    return null;
  }
}

async function devServerUp(origin) {
  try {
    await fetch(origin, { signal: AbortSignal.timeout(3000) });
    return true;
  } catch {
    return false;
  }
}

async function runScenario(ctx, s, log) {
  const t0 = Date.now();
  const before = panicLines(ctx.app.log()).length;
  let result;
  try {
    result = await s.run(ctx);
  } catch (e) {
    result = { ok: false, detail: `threw: ${e.message.split('\n')[0]}` };
  }
  const panics = panicLines(ctx.app.log()).slice(before);
  if (panics.length) result = { ok: false, detail: `${result.detail}; panic in app output: ${panics[0].trim()}` };
  if (!ctx.app.running()) result = { ok: false, detail: `${result.detail}; the app process is gone (exit ${ctx.app.exit.code}, signal ${ctx.app.exit.signal})` };
  const row = { id: s.id, title: s.title, ok: result.ok, seconds: Number(((Date.now() - t0) / 1000).toFixed(1)), detail: result.detail };
  log(`${row.ok ? 'PASS' : 'FAIL'}  ${s.id.padEnd(14)} ${row.seconds}s  ${s.title}\n      ${row.detail}`);
  return row;
}

const opts = parseArgs(process.argv.slice(2));
if (opts.error) {
  console.error(HELP);
  exitWith(2, `Nothing ran (${opts.error}); see the usage above and rerun, e.g. \`${CMD}\`.`);
}
if (opts.help) {
  console.log(HELP);
  exitWith(0, `Printed the smoke help; start the dev server, then run \`${CMD}\`.`);
}
if (opts.list) {
  for (const s of SCENARIOS) console.log(`${s.id.padEnd(14)} ${s.title}`);
  exitWith(0, `Listed ${SCENARIOS.length} scenarios; run some with \`${CMD} --only <id,id>\`.`);
}
if (process.platform !== 'linux') failWith('linux-smoke runs on Linux only', 'Nothing ran because this is not Linux; on Windows drive the dev app with `node scripts/dev/shot.mjs` instead.');

const only = opts.only ? new Set(['startup', ...opts.only.split(',')]) : null;
const unknown = only && [...only].filter((id) => !SCENARIOS.some((s) => s.id === id));
if (unknown?.length) failWith(`unknown scenario ${unknown.join(', ')}`, `Nothing ran; list the scenario ids with \`${CMD} --list\` and rerun.`);
const useXvfb = !opts.display;
const missing = missingTools(useXvfb);
if (missing.length) failWith(`missing tools: ${missing.join(', ')}`, `Nothing ran; install them (sudo apt install xvfb xdotool x11-utils python3-gi dbus-bin) and rerun \`${CMD}\`.`);
const origin = opts.origin ? URL.parse(opts.origin)?.origin : devOrigin();
if (!origin || origin === 'null') failWith(`--origin ${opts.origin} is not a URL`, `Nothing ran; pass the dev server like \`${CMD} --origin http://localhost:1441\`.`);
if (opts.build) build(origin);
const bin = findBin(opts.bin);
if (!existsSync(bin)) failWith(`no debug binary at ${bin}`, `Nothing ran; build it once with \`${CMD} --build\` (or run npm run dev:app:linux) and rerun.`);
if (!(await devServerUp(origin))) failWith(`no dev server on ${origin}`, `Nothing ran because the debug app needs the dev server; start \`node scripts/dev-vite.mjs\` in its own terminal tab (or npm run dev:app:linux) and rerun.`);

const log = (line) => {
  if (!opts.json) console.log(line);
};
const stale = staleNote(bin);
if (stale) log(stale);
log(`linux-smoke: ${bin}\n  page from ${origin}, display ${opts.display ?? `Xvfb ${opts.size}`}`);

const startMs = 60000;
const launch = () => launchApp({ bin, cwd: dirname(dirname(dirname(bin))), useXvfb, display: opts.display, size: opts.size, keepProfile: opts.keep, appOrigin: origin, startMs, extraEnv: opts.env });
const ctx = {
  app: await launch(),
  /** A scenario that leaves main broken (navigated away) gets a fresh app, so the rest still mean something. */
  async relaunch() {
    await ctx.app.stop();
    ctx.app = await launch();
    if (ctx.app.page) await settle(ctx.app.page);
  },
  origin,
  startMs,
  dragSource: join(repoRoot, 'scripts', 'dev', 'linux-smoke', 'drag-source.py'),
  stepFile: (name) => join(repoRoot, 'scripts', 'dev', 'smoke-steps', name),
};
const rows = [];
try {
  for (const s of SCENARIOS) {
    if (only && !only.has(s.id)) continue;
    rows.push(await runScenario(ctx, s, log));
    if (s.id === 'startup' && !rows.at(-1).ok) break;
  }
} finally {
  await ctx.app.stop();
}

const failed = rows.filter((r) => !r.ok);
const summary = `${rows.length - failed.length}/${rows.length} passed`;
const keepNote = opts.keep ? ` Profiles and app.log kept under ~/.cache/ruforge-smoke-*.` : '';
const hint = failed.length
  ? `Smoke ${summary}; failing: ${failed.map((r) => r.id).join(', ')}. Read each FAIL line, fix the cause, and rerun \`${CMD} --only ${failed.map((r) => r.id).join(',')}\` (add --keep to read app.log).${keepNote}`
  : `Smoke ${summary} against the real app; nothing to fix.${keepNote}`;
if (opts.json) {
  printJson({ ok: !failed.length, exit_code: failed.length ? 1 : 0, bin, origin, scenarios: rows, ...(failed.length ? { error: { code: 'scenario_failed', message: summary } } : {}) }, hint);
  process.exit(failed.length ? 1 : 0);
}
log(`\n${summary}`);
exitWith(failed.length ? 1 : 0, hint);
