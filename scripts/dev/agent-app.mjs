// A second, hidden copy of the debug app for agent screenshots and clips, so the maintainer's own dev
// window stays free. Prior art (hypothesi/mcp-server-tauri, tauri-playwright, Playwright's WebView2
// guide) runs agents against the one dev instance; this copies the exe (Windows locks a running one),
// gives it its own profile through RUFORGE_AGENT_PROFILE and its own CDP port, and keeps it off-screen.
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { exitWith, printJson, setHint, useHints } from '../agent-hint.mjs';
import { buildVault, readPicks } from './agent-app/library.mjs';
import { AGENT_CDP_PORT, agentIdentifier, markFirstRunSeen, profileDirs, seedProfile, wipeProfile } from './agent-app/profile.mjs';
import { AGENT_WORK_DIR, updateState } from './agent-app/state.mjs';
import { pickAppPage } from './record/args.mjs';

useHints();

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const work = AGENT_WORK_DIR;
const paths = {
  sourceExe: join(repoRoot, 'src-tauri', 'target', 'debug', 'ruforge.exe'),
  exe: join(work, 'bin', 'ruforge.exe'),
  vault: join(work, 'vault'),
  pid: join(work, 'agent.pid'),
  log: join(work, 'agent.log'),
  picks: join(repoRoot, 'scripts', 'dev', 'agent-app', 'picks.json'),
};
const VITE_PORT = 1430;

const HELP = `Run a hidden second RuForge (debug build) for agent screenshots and clips.
Your own dev window and its data are never touched; it opens no CDP port at all, so this copy is the
only RuForge an agent can drive. shot.mjs and record.mjs start it on their own when it is down.

usage: node scripts/dev/agent-app.mjs <start|stop|status|reset> [--json] [--rebuild-library]

  start               start it (reuses a running one); prints the CDP port
  stop                end it and every child it spawned
  status              running or not, and where it lives
  reset               stop it, delete its profile and its library (next start seeds again)
  --rebuild-library   with start: rebuild .agent-app/vault from scripts/dev/agent-app/picks.json

Then: node scripts/dev/shot.mjs <name>   (or record.mjs); your window's logs: node scripts/dev/dev-logs.mjs

The window sits off-screen, out of the taskbar, with no tray icon. Overlay windows the app opens on
purpose (island, miniplayer, game overlay) still appear on a real monitor; the seeded settings keep
them off unless a step turns them on.`;

const args = process.argv.slice(2);
const json = args.includes('--json');
const action = args.find((a) => !a.startsWith('--'));

function done(result, hint) {
  if (json) printJson({ ok: true, exit_code: 0, ...result }, hint);
  else setHint(hint);
  process.exit(0);
}

function fail(code, message, hint, exitCode = 1) {
  if (json) {
    printJson({ ok: false, exit_code: exitCode, error: { code, message } }, hint);
    process.exit(exitCode);
  }
  console.error(message);
  exitWith(exitCode, hint);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const probe = (port, host) =>
  new Promise((resolve) => {
    const sock = net.connect({ port, host });
    sock.once('connect', () => (sock.destroy(), resolve(true)));
    sock.once('error', () => resolve(false));
  });

// Vite binds "localhost", which on Windows is often ::1 only; WebView2's CDP binds 127.0.0.1.
const portOpen = async (port) => (await probe(port, '127.0.0.1')) || probe(port, '::1');

async function waitForPort(port, ms) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(500)) if (await portOpen(port)) return true;
  return false;
}

function readPid() {
  try {
    return Number(readFileSync(paths.pid, 'utf8').trim()) || null;
  } catch {
    return null;
  }
}

function alive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function ensureVite() {
  if (await portOpen(VITE_PORT)) return 'reused';
  const child = spawn(process.execPath, [join(repoRoot, 'scripts', 'dev-vite.mjs')], {
    cwd: repoRoot,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
  if (!(await waitForPort(VITE_PORT, 60_000))) {
    fail('vite-down', `Vite did not come up on ${VITE_PORT}.`, 'The agent app needs the dev server; check logs/vite-dev.log, fix the error there and rerun `node scripts/dev/agent-app.mjs start`.');
  }
  return 'started';
}

function refreshExe() {
  if (!existsSync(paths.sourceExe)) {
    fail('no-debug-build', `No debug build at ${paths.sourceExe}.`, 'Build it once with `npm run dev:app` (or `cargo build` in src-tauri), then rerun `node scripts/dev/agent-app.mjs start`.');
  }
  const src = statSync(paths.sourceExe);
  const have = existsSync(paths.exe) ? statSync(paths.exe) : null;
  if (have && have.size === src.size && have.mtimeMs >= src.mtimeMs) return false;
  mkdirSync(dirname(paths.exe), { recursive: true });
  copyFileSync(paths.sourceExe, paths.exe);
  return true;
}

function prepareLibrary(rebuild) {
  const picks = readPicks(paths.picks);
  if (!picks) return { note: 'no picks.json, library left empty' };
  if (rebuild) rmSync(paths.vault, { recursive: true, force: true });
  return buildVault({ picks, vault: paths.vault, repoRoot });
}

function launch() {
  mkdirSync(work, { recursive: true });
  const log = openSync(paths.log, 'a');
  const env = { ...process.env, RUFORGE_AGENT_PROFILE: '1' };
  // Replaces rather than appends, so no flag inherited from the maintainer's shell rides along.
  // The occlusion flags repeat the app's own so the off-screen window keeps painting either way.
  env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = [
    `--remote-debugging-port=${AGENT_CDP_PORT}`,
    // It runs off-screen, so anything it plays is sound the maintainer cannot find.
    '--mute-audio',
    '--disable-features=CalculateNativeWinOcclusion',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
  ].join(' ');
  delete env.WEBVIEW2_USER_DATA_FOLDER;
  const child = spawn(paths.exe, [], { cwd: dirname(paths.exe), env, detached: true, stdio: ['ignore', log, log], windowsHide: true });
  child.unref();
  writeFileSync(paths.pid, String(child.pid));
  return child.pid;
}

async function settleFirstRun() {
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${AGENT_CDP_PORT}`, { timeout: 10_000 });
  const pages = browser.contexts().flatMap((c) => c.pages());
  const page = await pickAppPage(pages);
  if (!page) return false;
  await page.waitForLoadState('load');
  const version = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8')).version;
  return markFirstRunSeen(page, version);
}

async function start() {
  const running = readPid();
  if (alive(running) && (await portOpen(AGENT_CDP_PORT))) {
    done({ pid: running, port: AGENT_CDP_PORT, reused: true }, `The agent app is already running on CDP port ${AGENT_CDP_PORT}; shoot it with \`node scripts/dev/shot.mjs <name>\`.`);
  }
  if (await portOpen(AGENT_CDP_PORT)) {
    fail('port-busy', `Port ${AGENT_CDP_PORT} is taken by something that is not the agent app.`, `Free port ${AGENT_CDP_PORT} (close whatever listens there), then rerun \`node scripts/dev/agent-app.mjs start\`.`);
  }
  const dirs = profileDirs(agentIdentifier(repoRoot));
  const vite = await ensureVite();
  const copied = refreshExe();
  const library = prepareLibrary(args.includes('--rebuild-library'));
  seedProfile(dirs, paths.vault);
  const pid = launch();
  if (!(await waitForPort(AGENT_CDP_PORT, 90_000)) || !alive(pid)) {
    fail('no-cdp', `The agent app did not open CDP on ${AGENT_CDP_PORT}; see ${paths.log}.`, 'Read the end of .agent-app/agent.log for the cause, fix it and rerun `node scripts/dev/agent-app.mjs start`.');
  }
  const firstRun = await settleFirstRun();
  updateState({ pid, startedAt: Date.now(), libraryItems: (library.added ?? 0) + (library.kept ?? 0) });
  if (!json) console.log(`agent app pid ${pid}, CDP ${AGENT_CDP_PORT}, profile ${dirs.data}`);
  done(
    { pid, port: AGENT_CDP_PORT, vite, exeCopied: copied, firstRunSeeded: firstRun, library, profile: dirs },
    `The hidden agent app is up on CDP port ${AGENT_CDP_PORT}; shoot it with \`node scripts/dev/shot.mjs <name>\` and stop it with \`node scripts/dev/agent-app.mjs stop\` when done.`,
  );
}

async function killTree(pid) {
  await new Promise((resolve) => spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }).once('exit', resolve));
}

async function stop({ quiet = false } = {}) {
  const pid = readPid();
  const wasRunning = alive(pid);
  if (wasRunning) {
    await killTree(pid);
    updateState({ stoppedAt: Date.now() });
  }
  rmSync(paths.pid, { force: true });
  if (quiet) return wasRunning;
  done({ stopped: wasRunning, pid }, wasRunning ? 'Stopped the agent app; start it again with `node scripts/dev/agent-app.mjs start`.' : 'The agent app was not running; nothing to stop.');
}

async function status() {
  const pid = readPid();
  const up = alive(pid) && (await portOpen(AGENT_CDP_PORT));
  const dirs = profileDirs(agentIdentifier(repoRoot));
  if (!json) console.log(up ? `running, pid ${pid}, CDP ${AGENT_CDP_PORT}` : 'not running');
  done(
    { running: up, pid: up ? pid : null, port: AGENT_CDP_PORT, profile: dirs, vault: paths.vault },
    up ? `The agent app is running; shoot it with \`node scripts/dev/shot.mjs <name>\`.` : 'The agent app is not running; start it with `node scripts/dev/agent-app.mjs start`.',
  );
}

async function reset() {
  await stop({ quiet: true });
  // Its WebView2 processes can hold the profile for a moment after the parent dies.
  await sleep(1500);
  wipeProfile(profileDirs(agentIdentifier(repoRoot)));
  rmSync(paths.vault, { recursive: true, force: true });
  done({ reset: true }, 'Deleted the agent profile and library; `node scripts/dev/agent-app.mjs start` seeds them again.');
}

if (args.includes('--help') || args.includes('-h')) {
  console.log(HELP);
  exitWith(0, 'Printed usage and did nothing; run `node scripts/dev/agent-app.mjs start` to bring the agent app up.');
}
const known = new Set(['--json', '--rebuild-library']);
const unknown = args.filter((a) => a.startsWith('-') && !known.has(a));
const loose = args.filter((a) => !a.startsWith('-')).slice(1);
if (unknown.length || loose.length || !['start', 'stop', 'status', 'reset'].includes(action)) {
  fail('usage', `${HELP}\n\nUnknown input: ${[...unknown, ...loose].join(' ') || action || '(no action)'}`, 'Nothing ran; pass one of start, stop, status or reset, e.g. `node scripts/dev/agent-app.mjs start`.', 2);
}
if (process.platform !== 'win32') {
  fail('windows-only', 'The agent app runs on Windows only.', 'On Linux use `node scripts/dev/linux-smoke.mjs`, which already runs a throwaway second app on its own display.', 2);
}

try {
  await { start, stop, status, reset }[action]();
} catch (e) {
  fail('crash', e.message, `\`node scripts/dev/agent-app.mjs ${action}\` failed (${String(e.message).split('\n')[0].slice(0, 160)}); fix that and rerun.`);
}
